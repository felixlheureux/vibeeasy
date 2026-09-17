package clock

import "time"

// Clock abstracts time operations to enable deterministic unit and integration testing.
type Clock interface {
	Now() time.Time
	Since(t time.Time) time.Duration
	Sleep(d time.Duration)
}

type realClock struct{}

// New returns a real system clock backed by standard library time.
func New() Clock {
	return &realClock{}
}

func (r *realClock) Now() time.Time {
	return time.Now().UTC()
}

func (r *realClock) Since(t time.Time) time.Duration {
	return time.Since(t)
}

func (r *realClock) Sleep(d time.Duration) {
	time.Sleep(d)
}
