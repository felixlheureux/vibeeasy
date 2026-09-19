package source

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"path"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

// RevisionSnapshot represents a deterministic, packaged source revision.
type RevisionSnapshot struct {
	RevisionID uuid.UUID
	Digest     string
	Archive    []byte
}

// CreateRevisionSnapshot packs files into a reproducible, deterministic tar.gz archive.
func CreateRevisionSnapshot(revisionID uuid.UUID, files map[string][]byte, modes ...map[string]string) (*RevisionSnapshot, error) {
	var buf bytes.Buffer
	digest, err := WriteRevisionArchive(&buf, files, modes...)
	if err != nil {
		return nil, fmt.Errorf("write revision archive: %w", err)
	}

	return &RevisionSnapshot{
		RevisionID: revisionID,
		Digest:     digest,
		Archive:    buf.Bytes(),
	}, nil
}

// WriteRevisionArchive writes a deterministic, sorted tar.gz archive of the files to w,
// returning the hex-encoded SHA-256 digest of the compressed stream.
func WriteRevisionArchive(w io.Writer, files map[string][]byte, modes ...map[string]string) (string, error) {
	hasher := sha256.New()
	multiWriter := io.MultiWriter(w, hasher)

	gw, err := gzip.NewWriterLevel(multiWriter, gzip.BestCompression)
	if err != nil {
		return "", err
	}
	// Zero out gzip header timestamp for byte-level determinism
	gw.Header.ModTime = time.Unix(0, 0).UTC()
	gw.Header.OS = 255 // unknown OS

	tw := tar.NewWriter(gw)

	// Sort file paths alphabetically
	paths := make([]string, 0, len(files))
	for p := range files {
		clean := path.Clean(strings.TrimPrefix(p, "/"))
		if clean != "." && clean != "" {
			paths = append(paths, clean)
		}
	}
	sort.Strings(paths)

	fixedTime := time.Unix(0, 0).UTC()

	for _, p := range paths {
		content := files[p]
		if content == nil {
			content = []byte{}
		}

		mode := int64(0644)
		if len(modes) > 0 && modes[0][p] != "" {
			mode, err = strconv.ParseInt(modes[0][p], 8, 64)
			if err != nil || (mode != 0644 && mode != 0755) {
				return "", fmt.Errorf("invalid source mode for %s", p)
			}
		}

		hdr := &tar.Header{
			Name:     p,
			Mode:     mode,
			Size:     int64(len(content)),
			ModTime:  fixedTime,
			Uid:      0,
			Gid:      0,
			Uname:    "vibeeasy",
			Gname:    "vibeeasy",
			Format:   tar.FormatPAX,
			Typeflag: tar.TypeReg,
		}

		if err := tw.WriteHeader(hdr); err != nil {
			return "", fmt.Errorf("write tar header for %s: %w", p, err)
		}

		if len(content) > 0 {
			if _, err := tw.Write(content); err != nil {
				return "", fmt.Errorf("write tar content for %s: %w", p, err)
			}
		}
	}

	if err := tw.Close(); err != nil {
		return "", fmt.Errorf("close tar writer: %w", err)
	}

	if err := gw.Close(); err != nil {
		return "", fmt.Errorf("close gzip writer: %w", err)
	}

	return hex.EncodeToString(hasher.Sum(nil)), nil
}
