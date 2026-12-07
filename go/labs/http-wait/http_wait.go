package main

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"slices"
	"sync"
	"time"
)

const limit = 5 * time.Second

type connIDKey struct{}

type requestObservation struct {
	id   int
	path string
	ctx  context.Context
	live bool
}

type journal struct {
	mu    sync.Mutex
	lines []string
}

func (j *journal) add(format string, args ...any) {
	j.mu.Lock()
	defer j.mu.Unlock()
	j.lines = append(j.lines, fmt.Sprintf(format, args...))
}

func (j *journal) snapshot() []string {
	j.mu.Lock()
	defer j.mu.Unlock()
	return slices.Clone(j.lines)
}

func exchange(conn net.Conn, reader *bufio.Reader, path string, closeAfter bool) error {
	req, err := http.NewRequest(http.MethodGet, "http://"+conn.RemoteAddr().String()+path, nil)
	if err != nil {
		return err
	}
	req.Close = closeAfter
	if err := req.Write(conn); err != nil {
		return fmt.Errorf("write %s: %w", path, err)
	}

	resp, err := http.ReadResponse(reader, req)
	if err != nil {
		return fmt.Errorf("read %s: %w", path, err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return fmt.Errorf("read body %s: %w", path, err)
	}
	if resp.Proto != "HTTP/1.1" || resp.StatusCode != 200 ||
		string(body) != path+"\n" || resp.Close != closeAfter {
		return fmt.Errorf("%s: unexpected response: %s %d body=%q close=%v",
			path, resp.Proto, resp.StatusCode, body, resp.Close)
	}
	fmt.Printf("client path=%s proto=%s status=%d body=%q close=%v\n",
		path, resp.Proto, resp.StatusCode, body, resp.Close)
	return nil
}

func wait(ctx context.Context, signal <-chan struct{}, event string) error {
	select {
	case <-signal:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for %s: %w", event, ctx.Err())
	}
}

func run() error {
	ctx, cancel := context.WithTimeout(context.Background(), limit)
	defer cancel()
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	defer listener.Close()

	var log journal
	var ids sync.Map // net.Conn → connection ID
	nextID := 0      // ConnContext is called from this server's single Serve loop.
	idle := make(chan struct{}, 1)
	closed := make(chan struct{}, 1)
	observations := make(chan requestObservation, 2)
	server := &http.Server{
		ReadHeaderTimeout: limit,
		WriteTimeout:      limit,
		IdleTimeout:       limit,
		ConnContext: func(parent context.Context, conn net.Conn) context.Context {
			nextID++
			ids.Store(conn, nextID)
			log.add("accept id=%d", nextID)
			return context.WithValue(parent, connIDKey{}, nextID)
		},
		ConnState: func(conn net.Conn, state http.ConnState) {
			id, _ := ids.Load(conn)
			log.add("state id=%v %s", id, state)
			switch state {
			case http.StateIdle:
				select {
				case idle <- struct{}{}:
				default:
				}
			case http.StateClosed:
				ids.Delete(conn)
				select {
				case closed <- struct{}{}:
				default:
				}
			}
		},
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			path := r.URL.Path
			requestCtx := r.Context()
			id, _ := requestCtx.Value(connIDKey{}).(int)
			live := requestCtx.Err() == nil
			log.add("handler id=%d path=%s ctx_live=%v", id, path, live)
			select {
			case observations <- requestObservation{id: id, path: path, ctx: requestCtx, live: live}:
			default:
				http.Error(w, "unexpected request count", http.StatusInternalServerError)
				return
			}
			// A fixed, short response for each of the two read-only requests.
			_, _ = fmt.Fprintln(w, path)
		}),
	}
	serveDone := make(chan error, 1)
	go func() { serveDone <- server.Serve(listener) }()
	defer server.Close()
	defer func() {
		fmt.Println("server journal:")
		for _, line := range log.snapshot() {
			fmt.Println(line)
		}
	}()

	dialer := net.Dialer{}
	conn, err := dialer.DialContext(ctx, "tcp4", listener.Addr().String())
	if err != nil {
		return err
	}
	defer conn.Close()
	deadline, _ := ctx.Deadline()
	if err := conn.SetDeadline(deadline); err != nil {
		return err
	}
	reader := bufio.NewReader(conn)

	if err := exchange(conn, reader, "/one", false); err != nil {
		return err
	}
	if err := wait(ctx, idle, "StateIdle"); err != nil {
		return err
	}
	first := <-observations // The handler records the observation before writing the 200 response.
	if first.ctx.Err() != context.Canceled {
		return fmt.Errorf("/one context after StateIdle: %v", first.ctx.Err())
	}
	fmt.Println("check /one context canceled before /two")

	if err := exchange(conn, reader, "/two", true); err != nil {
		return err
	}
	if err := wait(ctx, closed, "StateClosed"); err != nil {
		return err
	}
	second := <-observations
	if first.id != 1 || second.id != 1 || first.path != "/one" || second.path != "/two" ||
		!first.live || !second.live || first.ctx == second.ctx || second.ctx.Err() != context.Canceled {
		return fmt.Errorf("unexpected request contexts: first=%+v second=%+v", first, second)
	}
	fmt.Println("check both requests inherited id=1 and had distinct live contexts at entry")
	fmt.Println("check /two context canceled by StateClosed")

	if _, err := reader.ReadByte(); err != io.EOF {
		return fmt.Errorf("expected EOF after /two, got %v", err)
	}
	fmt.Println("check EOF on the same socket after /two")

	if err := server.Close(); err != nil {
		return err
	}
	select {
	case err := <-serveDone:
		if err != http.ErrServerClosed {
			return fmt.Errorf("server stopped: %v", err)
		}
	case <-ctx.Done():
		return fmt.Errorf("wait for Server.Serve: %w", ctx.Err())
	}
	want := []string{
		"accept id=1",
		"state id=1 new",
		"state id=1 active",
		"handler id=1 path=/one ctx_live=true",
		"state id=1 idle",
		"state id=1 active",
		"handler id=1 path=/two ctx_live=true",
		"state id=1 closed",
	}
	if got := log.snapshot(); !slices.Equal(got, want) {
		return fmt.Errorf("unexpected server journal: %q", got)
	}
	fmt.Println("PASS: one TCP connection, two HTTP/1.1 requests")
	return nil
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
