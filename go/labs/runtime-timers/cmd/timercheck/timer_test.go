package timercheck

import (
	"testing"
	"testing/synctest"
	"time"
)

func TestStop(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		timer := time.NewTimer(time.Hour)
		<-time.After(2 * time.Hour)

		stopped := timer.Stop()
		again := timer.Stop()
		if !stopped || again {
			t.Fatalf("Stop = %t, second Stop = %t; want true, false", stopped, again)
		}
		select {
		case value, open := <-timer.C:
			t.Fatalf("unexpected receive after Stop: value=%v, open=%t", value, open)
		default:
		}
		t.Logf("at %v: Stop=%t, second Stop=%t, receive not ready", time.Since(start), stopped, again)
	})
}

func TestReset(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		timer := time.NewTimer(time.Hour)
		if got := cap(timer.C); got != 0 {
			t.Fatalf("channel capacity = %d, want 0", got)
		}
		<-time.After(2 * time.Hour)

		wasActive := timer.Reset(3 * time.Hour)
		stamp := (<-timer.C).Sub(start)
		receivedAt := time.Since(start)
		if !wasActive || stamp != 5*time.Hour || receivedAt != 5*time.Hour {
			t.Fatalf("Reset=%t, stamp=%v, received at %v; want true, 5h, 5h", wasActive, stamp, receivedAt)
		}
		t.Logf("Reset at 2h=%t, stamp=%v, received at %v", wasActive, stamp, receivedAt)

		wasActive = timer.Reset(time.Hour)
		stamp = (<-timer.C).Sub(start)
		receivedAt = time.Since(start)
		if wasActive || stamp != 6*time.Hour || receivedAt != 6*time.Hour {
			t.Fatalf("Reset=%t, stamp=%v, received at %v; want false, 6h, 6h", wasActive, stamp, receivedAt)
		}
		t.Logf("Reset after receive=%t, stamp=%v, received at %v", wasActive, stamp, receivedAt)
	})
}
