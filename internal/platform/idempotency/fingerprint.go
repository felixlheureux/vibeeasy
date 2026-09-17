package idempotency

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
)

// ComputeFingerprint generates a deterministic SHA-256 hash across the target resource
// identifier and the request payload.
func ComputeFingerprint(targetResourceID string, payload any) (string, error) {
	var payloadBytes []byte
	if payload != nil {
		data, err := json.Marshal(payload)
		if err != nil {
			return "", fmt.Errorf("marshal payload for idempotency fingerprint: %w", err)
		}
		payloadBytes = data
	}

	h := sha256.New()
	h.Write([]byte(targetResourceID))
	h.Write([]byte(":"))
	h.Write(payloadBytes)

	return hex.EncodeToString(h.Sum(nil)), nil
}
