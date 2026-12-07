package deadlinecheck

import (
	"context"
	"testing"
	"testing/synctest"
	"time"
)

func checkClosed(t *testing.T, ctx context.Context, start time.Time, wantElapsed time.Duration, wantErr error) {
	t.Helper()
	select {
	case _, open := <-ctx.Done():
		if open {
			t.Fatal("Done delivered a value instead of closing")
		}
	default:
		t.Fatal("Done has not closed")
	}
	elapsed, err := time.Since(start), ctx.Err()
	if elapsed != wantElapsed || err != wantErr {
		t.Fatalf("closed at %v with %v; want %v with %v", elapsed, err, wantElapsed, wantErr)
	}
	t.Logf("Done closed at %v; Err=%v", elapsed, err)
}

func TestDeadlineExpiry(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		ctx, cancel := context.WithDeadline(context.Background(), start.Add(2*time.Hour))
		defer cancel()
		done := ctx.Done()

		select {
		case <-done:
			t.Fatal("Done closed before the future deadline")
		default:
		}
		<-done
		checkClosed(t, ctx, start, 2*time.Hour, context.DeadlineExceeded)
		cancel()
		if got := ctx.Err(); got != context.DeadlineExceeded {
			t.Fatalf("Err after cancel = %v; want DeadlineExceeded", got)
		}
	})
}

func TestDeadlineExplicitCancel(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		ctx, cancel := context.WithDeadline(context.Background(), start.Add(2*time.Hour))
		defer cancel()
		cancel()
		checkClosed(t, ctx, start, 0, context.Canceled)
	})
}

func TestDeadlineAlreadyPassed(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		ctx, cancel := context.WithDeadline(context.Background(), start.Add(-time.Hour))
		defer cancel()
		checkClosed(t, ctx, start, 0, context.DeadlineExceeded)
	})
}

func TestDeadlineEarlierParent(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		parentDeadline := start.Add(time.Hour)
		parent, cancelParent := context.WithDeadline(context.Background(), parentDeadline)
		defer cancelParent()
		child, cancelChild := context.WithDeadline(parent, start.Add(2*time.Hour))
		defer cancelChild()

		if got, ok := child.Deadline(); !ok || !got.Equal(parentDeadline) {
			t.Fatalf("child.Deadline() = %v, %t; want earlier deadline %v", got, ok, parentDeadline)
		}
		<-child.Done()
		checkClosed(t, child, start, time.Hour, context.DeadlineExceeded)
	})
}
