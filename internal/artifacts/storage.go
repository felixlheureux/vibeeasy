package artifacts

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// Storage defines the persistence contract for content-addressed artifact archives.
type Storage interface {
	SaveTemp(ctx context.Context, reader io.Reader) (tempPath string, hash string, size int64, err error)
	Finalize(ctx context.Context, tempPath, hash string) (finalPath string, err error)
	Open(ctx context.Context, storagePath string) (io.ReadCloser, error)
	Remove(ctx context.Context, path string) error
}

// LocalStorage implements Storage storing files on the local filesystem.
type LocalStorage struct {
	baseDir string
	tmpDir  string
}

// NewLocalStorage creates a LocalStorage engine with the specified base directory.
func NewLocalStorage(baseDir string) (*LocalStorage, error) {
	if baseDir == "" {
		baseDir = ".data/artifacts"
	}

	tmpDir := filepath.Join(baseDir, "tmp")
	if err := os.MkdirAll(tmpDir, 0755); err != nil {
		return nil, fmt.Errorf("create artifacts storage directories: %w", err)
	}

	return &LocalStorage{
		baseDir: baseDir,
		tmpDir:  tmpDir,
	}, nil
}

// SaveTemp streams the reader to a temporary file while calculating its SHA-256 hash.
func (s *LocalStorage) SaveTemp(ctx context.Context, reader io.Reader) (string, string, int64, error) {
	tmpFile, err := os.CreateTemp(s.tmpDir, "upload-*.tar.gz")
	if err != nil {
		return "", "", 0, fmt.Errorf("create temporary artifact file: %w", err)
	}
	defer tmpFile.Close()

	hasher := sha256.New()
	writer := io.MultiWriter(tmpFile, hasher)

	size, err := io.Copy(writer, reader)
	if err != nil {
		_ = os.Remove(tmpFile.Name())
		return "", "", 0, fmt.Errorf("stream artifact payload: %w", err)
	}

	hash := hex.EncodeToString(hasher.Sum(nil))
	return tmpFile.Name(), hash, size, nil
}

// Finalize atomically moves the temporary file to its final content-addressed destination.
func (s *LocalStorage) Finalize(ctx context.Context, tempPath, hash string) (string, error) {
	finalPath := filepath.Join(s.baseDir, hash+".tar.gz")

	// If destination already exists (deduplicated), delete the temp file
	if _, err := os.Stat(finalPath); err == nil {
		_ = os.Remove(tempPath)
		return finalPath, nil
	}

	if err := os.Rename(tempPath, finalPath); err != nil {
		return "", fmt.Errorf("finalize artifact storage path: %w", err)
	}

	return finalPath, nil
}

// Open opens a stored artifact archive for reading.
func (s *LocalStorage) Open(ctx context.Context, storagePath string) (io.ReadCloser, error) {
	file, err := os.Open(storagePath)
	if err != nil {
		return nil, fmt.Errorf("open artifact file: %w", err)
	}
	return file, nil
}

// Remove deletes an artifact file or temporary file from disk.
func (s *LocalStorage) Remove(ctx context.Context, path string) error {
	if err := os.Remove(path); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("remove artifact file: %w", err)
	}
	return nil
}
