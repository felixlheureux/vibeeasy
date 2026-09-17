package id

import (
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
)

const (
	// Crockford Base32 lowercase alphabet
	encodingAlphabet = "0123456789abcdefghjkmnpqrstvwxyz"
	encodedLength    = 26
)

var decTable = func() [256]byte {
	var table [256]byte
	for i := range table {
		table[i] = 0xFF
	}
	for i := 0; i < len(encodingAlphabet); i++ {
		table[encodingAlphabet[i]] = byte(i)
	}
	// Case-insensitivity: also accept uppercase
	for i := 0; i < len(encodingAlphabet); i++ {
		ch := encodingAlphabet[i]
		if ch >= 'a' && ch <= 'z' {
			table[ch-'a'+'A'] = byte(i)
		}
	}
	// Crockford substitutions for commonly confused chars
	table['O'] = 0
	table['o'] = 0
	table['I'] = 1
	table['i'] = 1
	table['L'] = 1
	table['l'] = 1
	return table
}()

// Encode converts a 16-byte UUID to a 26-character lowercase Crockford Base32 string.
func Encode(u uuid.UUID) string {
	b := u
	var dst [encodedLength]byte

	dst[0] = encodingAlphabet[(b[0]&224)>>5]
	dst[1] = encodingAlphabet[b[0]&31]
	dst[2] = encodingAlphabet[(b[1]&248)>>3]
	dst[3] = encodingAlphabet[((b[1]&7)<<2)|((b[2]&192)>>6)]
	dst[4] = encodingAlphabet[(b[2]&62)>>1]
	dst[5] = encodingAlphabet[((b[2]&1)<<4)|((b[3]&240)>>4)]
	dst[6] = encodingAlphabet[((b[3]&15)<<1)|((b[4]&128)>>7)]
	dst[7] = encodingAlphabet[(b[4]&124)>>2]

	dst[8] = encodingAlphabet[((b[4]&3)<<3)|((b[5]&224)>>5)]
	dst[9] = encodingAlphabet[b[5]&31]
	dst[10] = encodingAlphabet[(b[6]&248)>>3]
	dst[11] = encodingAlphabet[((b[6]&7)<<2)|((b[7]&192)>>6)]
	dst[12] = encodingAlphabet[(b[7]&62)>>1]
	dst[13] = encodingAlphabet[((b[7]&1)<<4)|((b[8]&240)>>4)]
	dst[14] = encodingAlphabet[((b[8]&15)<<1)|((b[9]&128)>>7)]
	dst[15] = encodingAlphabet[(b[9]&124)>>2]

	dst[16] = encodingAlphabet[((b[9]&3)<<3)|((b[10]&224)>>5)]
	dst[17] = encodingAlphabet[b[10]&31]
	dst[18] = encodingAlphabet[(b[11]&248)>>3]
	dst[19] = encodingAlphabet[((b[11]&7)<<2)|((b[12]&192)>>6)]
	dst[20] = encodingAlphabet[(b[12]&62)>>1]
	dst[21] = encodingAlphabet[((b[12]&1)<<4)|((b[13]&240)>>4)]
	dst[22] = encodingAlphabet[((b[13]&15)<<1)|((b[14]&128)>>7)]
	dst[23] = encodingAlphabet[(b[14]&124)>>2]

	dst[24] = encodingAlphabet[((b[14]&3)<<3)|((b[15]&224)>>5)]
	dst[25] = encodingAlphabet[b[15]&31]

	return string(dst[:])
}

// Decode parses a 26-character Crockford Base32 string into a 16-byte UUID.
func Decode(s string) (uuid.UUID, error) {
	if len(s) != encodedLength {
		return uuid.Nil, fmt.Errorf("invalid encoded ID length: got %d, expected %d", len(s), encodedLength)
	}

	var v [encodedLength]byte
	for i := 0; i < encodedLength; i++ {
		val := decTable[s[i]]
		if val == 0xFF {
			return uuid.Nil, fmt.Errorf("invalid character '%c' in ID at position %d", s[i], i)
		}
		v[i] = val
	}

	// First symbol contains only 3 bits (bits 127..125)
	if v[0] > 7 {
		return uuid.Nil, fmt.Errorf("ID out of 128-bit range (leading symbol overflow)")
	}

	var u uuid.UUID
	u[0] = (v[0] << 5) | v[1]
	u[1] = (v[2] << 3) | (v[3] >> 2)
	u[2] = (v[3] << 6) | (v[4] << 1) | (v[5] >> 4)
	u[3] = (v[5] << 4) | (v[6] >> 1)
	u[4] = (v[6] << 7) | (v[7] << 2) | (v[8] >> 3)

	u[5] = (v[8] << 5) | v[9]
	u[6] = (v[10] << 3) | (v[11] >> 2)
	u[7] = (v[11] << 6) | (v[12] << 1) | (v[13] >> 4)
	u[8] = (v[13] << 4) | (v[14] >> 1)
	u[9] = (v[14] << 7) | (v[15] << 2) | (v[16] >> 3)

	u[10] = (v[16] << 5) | v[17]
	u[11] = (v[18] << 3) | (v[19] >> 2)
	u[12] = (v[19] << 6) | (v[20] << 1) | (v[21] >> 4)
	u[13] = (v[21] << 4) | (v[22] >> 1)
	u[14] = (v[22] << 7) | (v[23] << 2) | (v[24] >> 3)
	u[15] = (v[24] << 5) | v[25]

	return u, nil
}

// New generates a new UUIDv7 and returns its prefixed string representation.
func New(prefix string) (string, error) {
	if !IsValidPrefix(prefix) {
		return "", apperror.InvalidID(fmt.Sprintf("unknown resource prefix '%s'", prefix))
	}
	u, err := uuid.NewV7()
	if err != nil {
		return "", fmt.Errorf("generate UUIDv7: %w", err)
	}
	return prefix + Encode(u), nil
}

// MustNew generates a new prefixed ID, panicking on error.
func MustNew(prefix string) string {
	id, err := New(prefix)
	if err != nil {
		panic(err)
	}
	return id
}

// Format takes a native UUID and returns its canonical prefixed representation.
func Format(prefix string, u uuid.UUID) string {
	return prefix + Encode(u)
}

// Parse validates the expected prefix and decodes the native UUID.
// Returns typed *apperror.Error with CodeInvalidID on any failure.
func Parse(expectedPrefix, rawID string) (uuid.UUID, error) {
	if !strings.HasPrefix(rawID, expectedPrefix) {
		return uuid.Nil, apperror.InvalidID(
			fmt.Sprintf("invalid resource ID '%s': expected prefix '%s'", rawID, expectedPrefix),
		)
	}

	payload := rawID[len(expectedPrefix):]
	u, err := Decode(payload)
	if err != nil {
		return uuid.Nil, apperror.InvalidID(
			fmt.Sprintf("invalid resource ID '%s': %v", rawID, err),
		)
	}

	return u, nil
}

// NewRequestID generates a canonical request identifier (`req_...`).
func NewRequestID() string {
	return MustNew(PrefixRequest)
}
