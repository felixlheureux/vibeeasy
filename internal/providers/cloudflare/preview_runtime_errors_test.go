package cloudflare

import (
	"errors"
	"net/http"
	"testing"
)

func TestBridgeAmbiguousFailuresRespectRequestSemantics(t *testing.T) {
	for _, method := range []string{http.MethodGet, http.MethodPost} {
		for _, status := range []int{0, 500, 502, 503, 504} {
			var cause error
			if status == 0 {
				cause = errors.New("connection lost")
			}
			err := normalizeBridgeRequestError(method, status, nil, cause)
			var provider *ProviderError
			if !errors.As(err, &provider) {
				t.Fatalf("expected normalized provider error, got %v", err)
			}
			want := OutcomeNeedsReconcile
			if method == http.MethodGet {
				want = OutcomeSafeToRetry
			}
			if provider.Outcome != want {
				t.Fatalf("%s HTTP %d: got %s, want %s", method, status, provider.Outcome, want)
			}
		}
	}
}
