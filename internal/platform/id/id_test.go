package id

import (
	"errors"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
)

func TestID_Roundtrip(t *testing.T) {
	for i := 0; i < 100; i++ {
		orig, err := uuid.NewV7()
		if err != nil {
			t.Fatalf("failed to generate UUIDv7: %v", err)
		}

		encoded := Encode(orig)
		if len(encoded) != encodedLength {
			t.Fatalf("expected encoded length %d, got %d", encodedLength, len(encoded))
		}

		decoded, err := Decode(encoded)
		if err != nil {
			t.Fatalf("failed to decode valid ID: %v", err)
		}

		if orig != decoded {
			t.Fatalf("roundtrip mismatch: orig=%s, decoded=%s", orig, decoded)
		}
	}
}

func TestID_PrefixFormatAndParse(t *testing.T) {
	u, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("failed to create UUID: %v", err)
	}

	formatted := Format(PrefixApp, u)
	if !strings.HasPrefix(formatted, PrefixApp) {
		t.Fatalf("expected prefix '%s', got '%s'", PrefixApp, formatted)
	}

	parsed, err := Parse(PrefixApp, formatted)
	if err != nil {
		t.Fatalf("expected successful parse, got: %v", err)
	}
	if parsed != u {
		t.Errorf("parsed UUID %s did not match original %s", parsed, u)
	}

	// Mismatched prefix must return CodeInvalidID
	_, err = Parse(PrefixDeployment, formatted)
	if err == nil {
		t.Fatal("expected error parsing app_ with dep_ prefix, got nil")
	}
	var appErr *apperror.Error
	if !errors.As(err, &appErr) || appErr.Code != apperror.CodeInvalidID {
		t.Errorf("expected CodeInvalidID, got: %v", err)
	}
}

func TestID_MonotonicChronologicalSortOrder(t *testing.T) {
	const count = 1000
	ids := make([]string, count)

	for i := 0; i < count; i++ {
		ids[i] = MustNew(PrefixOperation)
		// Minimal sleep or rapid sequence
		if i%100 == 0 {
			time.Sleep(1 * time.Millisecond)
		}
	}

	// Verify the array is already monotonically sorted
	isSorted := sort.StringsAreSorted(ids)
	if !isSorted {
		t.Fatal("expected UUIDv7 encoded IDs to be strictly monotonically sorted by creation time")
	}
}

func TestID_RejectsMalformed(t *testing.T) {
	t.Run("too short", func(t *testing.T) {
		_, err := Parse(PrefixUser, "usr_123")
		if err == nil {
			t.Fatal("expected error for short ID")
		}
	})

	t.Run("invalid character", func(t *testing.T) {
		// 'u' is excluded from Crockford Base32 alphabet
		badID := PrefixUser + "0123456789abcdefghjkuv0000"
		_, err := Parse(PrefixUser, badID)
		if err == nil {
			t.Fatal("expected error for invalid character 'u'")
		}
	})

	t.Run("overflow character", func(t *testing.T) {
		// First symbol > 7 indicates overflow (> 128 bits)
		// '8' has value 8 > 7
		overflowID := PrefixUser + "80000000000000000000000000"
		_, err := Parse(PrefixUser, overflowID)
		if err == nil {
			t.Fatal("expected error for leading symbol overflow")
		}
	})
}

func TestID_NewRequestID(t *testing.T) {
	reqID := NewRequestID()
	if !strings.HasPrefix(reqID, PrefixRequest) {
		t.Errorf("expected request ID to start with '%s', got '%s'", PrefixRequest, reqID)
	}
	_, err := Parse(PrefixRequest, reqID)
	if err != nil {
		t.Errorf("expected valid request ID parse, got: %v", err)
	}
}

func TestID_SourceAndRevisionPrefixes(t *testing.T) {
	prefixes := []string{PrefixSource, PrefixRevision, PrefixPreview, PrefixBuild, PrefixArtifact, PrefixDeployment}
	for _, p := range prefixes {
		if !IsValidPrefix(p) {
			t.Errorf("expected prefix %s to be valid", p)
		}
		newID := MustNew(p)
		if !strings.HasPrefix(newID, p) {
			t.Errorf("expected %s to have prefix %s", newID, p)
		}
		parsed, err := Parse(p, newID)
		if err != nil {
			t.Errorf("failed to parse %s: %v", newID, err)
		}
		if parsed == uuid.Nil {
			t.Errorf("parsed UUID for %s should not be nil", newID)
		}
	}
}

