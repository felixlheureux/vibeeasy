package source_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"io"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/source"
)

func TestSnapshot_Determinism(t *testing.T) {
	files1 := map[string][]byte{
		"src/index.ts":   []byte("console.log('hello');"),
		"package.json":   []byte(`{"name":"test"}`),
		"scripts/run.sh": []byte("#!/bin/bash\necho 1"),
	}

	files2 := map[string][]byte{
		"scripts/run.sh": []byte("#!/bin/bash\necho 1"),
		"package.json":   []byte(`{"name":"test"}`),
		"src/index.ts":   []byte("console.log('hello');"),
	}

	revID := uuid.New()

	snap1, err := source.CreateRevisionSnapshot(revID, files1, map[string]string{"scripts/run.sh": "0755"})
	if err != nil {
		t.Fatalf("snapshot 1 failed: %v", err)
	}

	snap2, err := source.CreateRevisionSnapshot(revID, files2, map[string]string{"scripts/run.sh": "0755"})
	if err != nil {
		t.Fatalf("snapshot 2 failed: %v", err)
	}

	if snap1.Digest != snap2.Digest {
		t.Fatalf("expected identical digest for identical files regardless of map ordering: %s != %s", snap1.Digest, snap2.Digest)
	}

	if !bytes.Equal(snap1.Archive, snap2.Archive) {
		t.Fatalf("expected identical bytes for identical files")
	}

	// Verify extraction order and modes
	gr, err := gzip.NewReader(bytes.NewReader(snap1.Archive))
	if err != nil {
		t.Fatalf("gzip reader failed: %v", err)
	}
	defer gr.Close()

	tr := tar.NewReader(gr)
	var extractedFiles []string
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatalf("tar read error: %v", err)
		}
		extractedFiles = append(extractedFiles, hdr.Name)

		if hdr.Name == "scripts/run.sh" && hdr.Mode != 0755 {
			t.Errorf("expected 0755 for scripts/run.sh, got %o", hdr.Mode)
		}
		if hdr.Name == "package.json" && hdr.Mode != 0644 {
			t.Errorf("expected 0644 for package.json, got %o", hdr.Mode)
		}
	}

	expectedOrder := []string{"package.json", "scripts/run.sh", "src/index.ts"}
	if len(extractedFiles) != len(expectedOrder) {
		t.Fatalf("expected %d files, got %d", len(expectedOrder), len(extractedFiles))
	}
	for i, name := range expectedOrder {
		if extractedFiles[i] != name {
			t.Errorf("at index %d: expected %s, got %s", i, name, extractedFiles[i])
		}
	}
}

func TestSnapshotPreservesManifestModes(t *testing.T) {
	snap, err := source.CreateRevisionSnapshot(uuid.New(), map[string][]byte{"run": []byte("executable"), "script.sh": []byte("data")}, map[string]string{"run": "0755", "script.sh": "0644"})
	if err != nil {
		t.Fatal(err)
	}
	gr, err := gzip.NewReader(bytes.NewReader(snap.Archive))
	if err != nil {
		t.Fatal(err)
	}
	defer gr.Close()
	tr := tar.NewReader(gr)
	for _, want := range []struct {
		name string
		mode int64
	}{{"run", 0755}, {"script.sh", 0644}} {
		hdr, err := tr.Next()
		if err != nil {
			t.Fatal(err)
		}
		if hdr.Name != want.name || hdr.Mode != want.mode {
			t.Fatalf("wrong manifest mode: %s %o", hdr.Name, hdr.Mode)
		}
	}
}
