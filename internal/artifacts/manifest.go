package artifacts

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"path/filepath"
	"strings"

	"github.com/vibeeasy/platform/internal/apperror"
)

// ManifestV1 represents the version 1 artifact manifest contract.
type ManifestV1 struct {
	ManifestVersion int               `json:"manifest_version"`
	Runtime         string            `json:"runtime"`
	Entrypoint      string            `json:"entrypoint"`
	Assets          *AssetsConfig     `json:"assets,omitempty"`
	Bindings        []BindingConfig   `json:"bindings,omitempty"`
	Migrations      []MigrationConfig `json:"migrations,omitempty"`
}

type AssetsConfig struct {
	Directory string `json:"directory"`
}

type BindingConfig struct {
	Name            string `json:"name"`
	Type            string `json:"type"`
	LogicalResource string `json:"logical_resource"`
}

type MigrationConfig struct {
	ID     string `json:"id"`
	Path   string `json:"path"`
	SHA256 string `json:"sha256"`
}

// ArchiveInspection contains the extracted manifest and verified files in the archive.
type ArchiveInspection struct {
	Manifest *ManifestV1
	Raw      map[string]any
}

// ValidateManifestStructure checks syntactic and invariant requirements of the manifest.
func ValidateManifestStructure(m *ManifestV1) error {
	if m.ManifestVersion != 1 {
		return apperror.New(
			apperror.CodeArtifactInvalid,
			fmt.Sprintf("unsupported manifest_version: %d (expected 1)", m.ManifestVersion),
		)
	}

	if strings.TrimSpace(m.Runtime) == "" {
		return apperror.New(apperror.CodeArtifactInvalid, "runtime must be specified")
	}

	if strings.TrimSpace(m.Entrypoint) == "" {
		return apperror.New(apperror.CodeArtifactInvalid, "entrypoint must be specified")
	}

	if isUnsafePath(m.Entrypoint) {
		return apperror.New(apperror.CodeArtifactInvalid, "entrypoint path must be relative without traversal")
	}

	if m.Assets != nil && isUnsafePath(m.Assets.Directory) {
		return apperror.New(apperror.CodeArtifactInvalid, "assets.directory path must be relative without traversal")
	}

	for _, b := range m.Bindings {
		if strings.TrimSpace(b.Name) == "" || strings.TrimSpace(b.Type) == "" {
			return apperror.New(apperror.CodeArtifactInvalid, "binding must contain name and type")
		}
		if strings.TrimSpace(b.LogicalResource) == "" {
			return apperror.New(apperror.CodeArtifactInvalid, fmt.Sprintf("binding %q must specify a logical_resource", b.Name))
		}
		// Invariant: logical_resource must NOT look like a provider UUID or resource ID
		if strings.Contains(b.LogicalResource, "-") && len(b.LogicalResource) == 36 {
			return apperror.New(apperror.CodeArtifactInvalid, fmt.Sprintf("binding %q contains concrete provider UUID instead of logical resource name", b.Name))
		}
	}

	for _, mig := range m.Migrations {
		if strings.TrimSpace(mig.ID) == "" {
			return apperror.New(apperror.CodeArtifactInvalid, "migration id must be specified")
		}
		if strings.TrimSpace(mig.Path) == "" || isUnsafePath(mig.Path) {
			return apperror.New(apperror.CodeArtifactInvalid, fmt.Sprintf("migration %q has invalid path %q", mig.ID, mig.Path))
		}
		if len(mig.SHA256) != 64 {
			return apperror.New(apperror.CodeArtifactInvalid, fmt.Sprintf("migration %q has invalid sha256 checksum", mig.ID))
		}
	}

	return nil
}

// InspectTarGz inspects a .tar.gz archive stream, extracts manifest.json, and verifies all referenced files.
func InspectTarGz(r io.Reader) (*ArchiveInspection, error) {
	gz, err := gzip.NewReader(r)
	if err != nil {
		return nil, apperror.Wrap(apperror.CodeArtifactInvalid, "invalid gzip archive format", err)
	}
	defer gz.Close()

	tr := tar.NewReader(gz)

	filesFound := make(map[string][]byte)
	var manifestData []byte

	for {
		header, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, apperror.Wrap(apperror.CodeArtifactInvalid, "failed to read tar entry", err)
		}

		cleanPath := filepath.Clean(header.Name)
		if isUnsafePath(cleanPath) {
			return nil, apperror.New(apperror.CodeArtifactInvalid, fmt.Sprintf("archive contains unsafe path: %q", header.Name))
		}

		if header.Typeflag == tar.TypeReg {
			var buf bytes.Buffer
			if _, err := io.Copy(&buf, tr); err != nil {
				return nil, apperror.Wrap(apperror.CodeArtifactInvalid, "failed to read archive entry content", err)
			}
			content := buf.Bytes()
			filesFound[cleanPath] = content

			if cleanPath == "manifest.json" {
				manifestData = content
			}
		}
	}

	if manifestData == nil {
		return nil, apperror.New(apperror.CodeArtifactInvalid, "archive is missing root manifest.json")
	}

	var m ManifestV1
	if err := json.Unmarshal(manifestData, &m); err != nil {
		return nil, apperror.Wrap(apperror.CodeArtifactInvalid, "manifest.json contains invalid JSON", err)
	}

	var raw map[string]any
	if err := json.Unmarshal(manifestData, &raw); err != nil {
		return nil, apperror.Wrap(apperror.CodeArtifactInvalid, "failed to parse manifest map", err)
	}

	if err := ValidateManifestStructure(&m); err != nil {
		return nil, err
	}

	// 1. Verify entrypoint exists in archive
	cleanEntrypoint := filepath.Clean(m.Entrypoint)
	if _, ok := filesFound[cleanEntrypoint]; !ok {
		return nil, apperror.New(
			apperror.CodeArtifactInvalid,
			fmt.Sprintf("entrypoint %q does not exist in archive", m.Entrypoint),
		)
	}

	// 2. Verify each migration file exists and matches declared SHA-256 checksum
	for _, mig := range m.Migrations {
		cleanMigPath := filepath.Clean(mig.Path)
		content, ok := filesFound[cleanMigPath]
		if !ok {
			return nil, apperror.New(
				apperror.CodeArtifactInvalid,
				fmt.Sprintf("migration file %q does not exist in archive", mig.Path),
			)
		}

		hasher := sha256.New()
		hasher.Write(content)
		computedHash := hex.EncodeToString(hasher.Sum(nil))

		if !strings.EqualFold(computedHash, mig.SHA256) {
			return nil, apperror.New(
				apperror.CodeArtifactInvalid,
				fmt.Sprintf("migration %q checksum mismatch: declared %s, computed %s", mig.ID, mig.SHA256, computedHash),
			)
		}
	}

	return &ArchiveInspection{
		Manifest: &m,
		Raw:      raw,
	}, nil
}

func isUnsafePath(p string) bool {
	clean := filepath.Clean(p)
	if filepath.IsAbs(clean) {
		return true
	}
	if strings.HasPrefix(clean, "..") || strings.Contains(clean, "/../") || strings.Contains(clean, `\..\`) {
		return true
	}
	return false
}
