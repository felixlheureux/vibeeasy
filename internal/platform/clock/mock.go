package clock

import (
	"sync"
	"time"
)

// MockClock provides a thread-safe deterministic simulated clock for testing.
type MockClock struct {
	mu      sync.RWMutex
	current time.Time
}

// NewMock initializes a MockClock set to the given initial time.
func NewMock(initial time.Time) *MockClock {
	return &MockClock{
		current: initial.UTC(),
	}
}

// Now returns the simulated current time.
func (m *MockClock) Now() time.Time {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.current
}

// Since returns the duration elapsed between the given time and simulated current time.
func (m *MockClock) Since(t time.Time) time.Duration {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.current.Sub(t)
}

// Sleep advances the simulated clock by the specified duration without blocking.
func (m *MockClock) Sleep(d time.Duration) {
	m.Advance(d)
}

// Advance shifts the simulated clock forward by the given duration.
func (m *MockClock) Advance(d time.Duration) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.current = m.current.Add(d)
}

// Set sets the simulated clock to an exact point in time.
func (m *MockClock) Set(t time.Time) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.current = t.UTC()
}
