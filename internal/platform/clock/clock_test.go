package clock

import (
	"testing"
	"time"
)

func TestRealClock(t *testing.T) {
	c := New()
	before := time.Now().UTC()
	now := c.Now()
	after := time.Now().UTC()

	if now.Before(before) || now.After(after) {
		t.Errorf("expected RealClock.Now() to be between %v and %v, got %v", before, after, now)
	}

	c.Sleep(5 * time.Millisecond)
	since := c.Since(now)
	if since < 5*time.Millisecond {
		t.Errorf("expected Since to be at least 5ms, got %v", since)
	}
}

func TestMockClock(t *testing.T) {
	initTime := time.Date(2026, 9, 16, 20, 0, 0, 0, time.UTC)
	mock := NewMock(initTime)

	if mock.Now() != initTime {
		t.Errorf("expected %v, got %v", initTime, mock.Now())
	}

	// Advance
	mock.Advance(10 * time.Minute)
	expected := initTime.Add(10 * time.Minute)
	if mock.Now() != expected {
		t.Errorf("expected %v, got %v", expected, mock.Now())
	}

	// Since
	if mock.Since(initTime) != 10*time.Minute {
		t.Errorf("expected 10m since initTime, got %v", mock.Since(initTime))
	}

	// Sleep advances time without real blocking
	mock.Sleep(30 * time.Minute)
	expected = expected.Add(30 * time.Minute)
	if mock.Now() != expected {
		t.Errorf("expected %v after Sleep, got %v", expected, mock.Now())
	}

	// Set
	newTime := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	mock.Set(newTime)
	if mock.Now() != newTime {
		t.Errorf("expected %v after Set, got %v", newTime, mock.Now())
	}
}
