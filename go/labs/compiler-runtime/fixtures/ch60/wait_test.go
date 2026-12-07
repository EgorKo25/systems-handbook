package scheduler

import (
	"context"
	"os"
	"runtime"
	"runtime/trace"
	"strconv"
	"testing"
	"testing/synctest"
)

func TestChannelWait(t *testing.T) {
	if got := runtime.GOMAXPROCS(0); got != 1 {
		t.Fatalf("run with GOMAXPROCS=1, got %d", got)
	}
	output, err := os.OpenFile("wait.trace", os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := output.Close(); err != nil {
			t.Error(err)
		}
	}()
	if err := trace.Start(output); err != nil {
		t.Fatal(err)
	}
	defer trace.Stop()

	ctx := context.Background()
	synctest.Test(t, func(t *testing.T) {
		data := make(chan int)
		result := make(chan int, 1)

		go func() {
			trace.Log(ctx, "scheduler.wait", "before-receive")
			value := <-data
			trace.Log(ctx, "scheduler.wait", "received="+strconv.Itoa(value))
			result <- value
		}()

		// In this group the receiver can only block durably at <-data.
		synctest.Wait()
		trace.Log(ctx, "scheduler.wait", "send=42")
		data <- 42
		if got := <-result; got != 42 {
			t.Fatalf("received %d, want 42", got)
		}
	})
}
