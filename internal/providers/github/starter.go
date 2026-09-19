package github

import (
	"embed"
	"io/fs"
)

//go:embed starter/* starter/src/*
var starterFS embed.FS

// StarterFiles returns map of relative path -> file content for the VibeEasy starter application.
func StarterFiles() (map[string][]byte, error) {
	files := make(map[string][]byte)
	err := fs.WalkDir(starterFS, "starter", func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		relPath := path[len("starter/"):]
		content, err := starterFS.ReadFile(path)
		if err != nil {
			return err
		}
		files[relPath] = content
		return nil
	})
	if err != nil {
		return nil, err
	}
	return files, nil
}
