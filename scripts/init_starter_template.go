package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/providers/github"
)

func main() {
	if envFile, err := os.Open(".env"); err == nil {
		scanner := bufio.NewScanner(envFile)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			parts := strings.SplitN(line, "=", 2)
			if len(parts) == 2 {
				key := strings.TrimSpace(parts[0])
				val := strings.Trim(strings.TrimSpace(parts[1]), `"'`)
				if os.Getenv(key) == "" && val != "" {
					os.Setenv(key, val)
				}
			}
		}
		_ = scanner.Err()
		envFile.Close()
	}

	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to load config: %v\n", err)
		os.Exit(1)
	}

	ctx := context.Background()

	privKey := cfg.GitHub.PrivateKey
	if privKey != "" && !strings.HasPrefix(privKey, "-----BEGIN") {
		content, err := os.ReadFile(privKey)
		if err != nil {
			fmt.Fprintf(os.Stderr, "failed to read private key file %s: %v\n", privKey, err)
			os.Exit(1)
		}
		privKey = strings.TrimSpace(string(content))
	}

	client := github.NewClient(github.Config{
		AppID:          cfg.GitHub.AppID,
		PrivateKey:     privKey,
		InstallationID: cfg.GitHub.InstallationID,
		Organization:   cfg.GitHub.Organization,
	})

	repoFullName := fmt.Sprintf("%s/starter", cfg.GitHub.Organization)
	fmt.Printf("==> Initializing template repository %s on GitHub...\n", repoFullName)

	token, err := client.GetInstallationToken(ctx, "")
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to get installation token: %v\n", err)
		os.Exit(1)
	}

	httpClient := &http.Client{Timeout: 30 * time.Second}

	// 1. Check if repo exists
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/repos/"+repoFullName, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/vnd.github+json")
	resp, err := httpClient.Do(req)
	if err != nil {
		fmt.Fprintf(os.Stderr, "check repo failed: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		fmt.Printf("==> Creating repository %s...\n", repoFullName)
		createPayload := map[string]any{
			"name":        "starter",
			"private":     true,
			"is_template": true,
			"description": "Canonical VibeEasy Starter Application Template",
		}
		body, _ := json.Marshal(createPayload)
		createReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.github.com/orgs/%s/repos", cfg.GitHub.Organization), bytes.NewReader(body))
		createReq.Header.Set("Authorization", "Bearer "+token)
		createReq.Header.Set("Accept", "application/vnd.github+json")
		createReq.Header.Set("Content-Type", "application/json")
		createResp, err := httpClient.Do(createReq)
		if err != nil {
			fmt.Fprintf(os.Stderr, "create repo failed: %v\n", err)
			os.Exit(1)
		}
		defer createResp.Body.Close()
		if createResp.StatusCode != http.StatusCreated && createResp.StatusCode != http.StatusOK {
			b, _ := io.ReadAll(createResp.Body)
			fmt.Fprintf(os.Stderr, "create repo returned %d: %s\n", createResp.StatusCode, string(b))
			os.Exit(1)
		}
		fmt.Println("==> Repository created.")
		time.Sleep(2 * time.Second)
	} else if resp.StatusCode == http.StatusOK {
		fmt.Println("==> Repository already exists.")
	} else {
		b, _ := io.ReadAll(resp.Body)
		fmt.Fprintf(os.Stderr, "check repo returned %d: %s\n", resp.StatusCode, string(b))
		os.Exit(1)
	}

	// 2. Check main ref
	refReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("https://api.github.com/repos/%s/git/refs/heads/main", repoFullName), nil)
	refReq.Header.Set("Authorization", "Bearer "+token)
	refReq.Header.Set("Accept", "application/vnd.github+json")
	refResp, err := httpClient.Do(refReq)
	if err != nil {
		fmt.Fprintf(os.Stderr, "check main ref failed: %v\n", err)
		os.Exit(1)
	}
	defer refResp.Body.Close()

	if refResp.StatusCode == http.StatusNotFound || refResp.StatusCode == http.StatusConflict {
		fmt.Println("==> Empty repo detected. Initializing README.md on main...")
		readmePayload := map[string]any{
			"message": "Initial commit",
			"content": base64.StdEncoding.EncodeToString([]byte("# VibeEasy Starter Application\n\nCanonical template application.\n")),
		}
		readmeBody, _ := json.Marshal(readmePayload)
		putReq, _ := http.NewRequestWithContext(ctx, http.MethodPut, fmt.Sprintf("https://api.github.com/repos/%s/contents/README.md", repoFullName), bytes.NewReader(readmeBody))
		putReq.Header.Set("Authorization", "Bearer "+token)
		putReq.Header.Set("Accept", "application/vnd.github+json")
		putReq.Header.Set("Content-Type", "application/json")
		putResp, err := httpClient.Do(putReq)
		if err != nil {
			fmt.Fprintf(os.Stderr, "put README failed: %v\n", err)
			os.Exit(1)
		}
		defer putResp.Body.Close()
		if putResp.StatusCode != http.StatusCreated && putResp.StatusCode != http.StatusOK {
			b, _ := io.ReadAll(putResp.Body)
			fmt.Fprintf(os.Stderr, "put README returned %d: %s\n", putResp.StatusCode, string(b))
			os.Exit(1)
		}
		time.Sleep(2 * time.Second)
	}

	// 3. Upload starter files as blobs and create starter commit
	starterDir := "internal/providers/github/starter"
	files := []string{
		"index.html",
		"package.json",
		"pnpm-lock.yaml",
		"vite.config.ts",
		"src/App.tsx",
		"src/main.tsx",
	}

	type treeItem struct {
		Path string `json:"path"`
		Mode string `json:"mode"`
		Type string `json:"type"`
		Sha  string `json:"sha"`
	}
	var treeEntries []treeItem

	for _, relPath := range files {
		fullPath := filepath.Join(starterDir, relPath)
		content, err := os.ReadFile(fullPath)
		if err != nil {
			fmt.Fprintf(os.Stderr, "read file %s failed: %v\n", fullPath, err)
			os.Exit(1)
		}

		blobPayload := map[string]any{
			"content":  base64.StdEncoding.EncodeToString(content),
			"encoding": "base64",
		}
		blobBody, _ := json.Marshal(blobPayload)
		bReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.github.com/repos/%s/git/blobs", repoFullName), bytes.NewReader(blobBody))
		bReq.Header.Set("Authorization", "Bearer "+token)
		bReq.Header.Set("Accept", "application/vnd.github+json")
		bReq.Header.Set("Content-Type", "application/json")
		bResp, err := httpClient.Do(bReq)
		if err != nil {
			fmt.Fprintf(os.Stderr, "create blob %s failed: %v\n", relPath, err)
			os.Exit(1)
		}
		if bResp.StatusCode != http.StatusCreated {
			respBytes, _ := io.ReadAll(bResp.Body)
			fmt.Fprintf(os.Stderr, "create blob %s returned %d: %s\n", relPath, bResp.StatusCode, string(respBytes))
			os.Exit(1)
		}
		var bResult struct {
			Sha string `json:"sha"`
		}
		_ = json.NewDecoder(bResp.Body).Decode(&bResult)
		if bResult.Sha == "" {
			fmt.Fprintf(os.Stderr, "create blob %s returned empty sha\n", relPath)
			os.Exit(1)
		}
		treeEntries = append(treeEntries, treeItem{
			Path: relPath,
			Mode: "100644",
			Type: "blob",
			Sha:  bResult.Sha,
		})
	}

	// 4. Create git tree
	treePayload := map[string]any{"tree": treeEntries}
	treeBody, _ := json.Marshal(treePayload)
	tReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.github.com/repos/%s/git/trees", repoFullName), bytes.NewReader(treeBody))
	tReq.Header.Set("Authorization", "Bearer "+token)
	tReq.Header.Set("Accept", "application/vnd.github+json")
	tReq.Header.Set("Content-Type", "application/json")
	tResp, err := httpClient.Do(tReq)
	if err != nil {
		fmt.Fprintf(os.Stderr, "create tree failed: %v\n", err)
		os.Exit(1)
	}
	defer tResp.Body.Close()
	var tResult struct {
		Sha string `json:"sha"`
	}
	_ = json.NewDecoder(tResp.Body).Decode(&tResult)
	if tResult.Sha == "" {
		fmt.Fprintf(os.Stderr, "create tree returned empty sha\n")
		os.Exit(1)
	}

	// Get latest main commit for parent
	mReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("https://api.github.com/repos/%s/git/refs/heads/main", repoFullName), nil)
	mReq.Header.Set("Authorization", "Bearer "+token)
	mReq.Header.Set("Accept", "application/vnd.github+json")
	mResp, err := httpClient.Do(mReq)
	if err != nil {
		fmt.Fprintf(os.Stderr, "get main ref failed: %v\n", err)
		os.Exit(1)
	}
	defer mResp.Body.Close()
	var mResult struct {
		Object struct {
			Sha string `json:"sha"`
		} `json:"object"`
	}
	_ = json.NewDecoder(mResp.Body).Decode(&mResult)

	// 5. Create commit
	var parents []string
	if mResult.Object.Sha != "" {
		parents = append(parents, mResult.Object.Sha)
	}
	commitPayload := map[string]any{
		"message": "Bootstrap VibeEasy starter application",
		"tree":    tResult.Sha,
		"parents": parents,
	}
	cBody, _ := json.Marshal(commitPayload)
	cReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.github.com/repos/%s/git/commits", repoFullName), bytes.NewReader(cBody))
	cReq.Header.Set("Authorization", "Bearer "+token)
	cReq.Header.Set("Accept", "application/vnd.github+json")
	cReq.Header.Set("Content-Type", "application/json")
	cResp, err := httpClient.Do(cReq)
	if err != nil {
		fmt.Fprintf(os.Stderr, "create commit failed: %v\n", err)
		os.Exit(1)
	}
	defer cResp.Body.Close()
	var cResult struct {
		Sha string `json:"sha"`
	}
	_ = json.NewDecoder(cResp.Body).Decode(&cResult)
	if cResult.Sha == "" {
		fmt.Fprintf(os.Stderr, "create commit returned empty sha\n")
		os.Exit(1)
	}
	fmt.Printf("==> Created starter commit: %s\n", cResult.Sha)

	// 6. Update main ref
	patchPayload := map[string]any{"sha": cResult.Sha, "force": true}
	pBody, _ := json.Marshal(patchPayload)
	pReq, _ := http.NewRequestWithContext(ctx, http.MethodPatch, fmt.Sprintf("https://api.github.com/repos/%s/git/refs/heads/main", repoFullName), bytes.NewReader(pBody))
	pReq.Header.Set("Authorization", "Bearer "+token)
	pReq.Header.Set("Accept", "application/vnd.github+json")
	pReq.Header.Set("Content-Type", "application/json")
	pResp, err := httpClient.Do(pReq)
	if err != nil {
		fmt.Fprintf(os.Stderr, "update main ref failed: %v\n", err)
		os.Exit(1)
	}
	pResp.Body.Close()

	// 7. Create/update vibeeasy/dev ref
	devPayload := map[string]any{
		"ref": "refs/heads/vibeeasy/dev",
		"sha": cResult.Sha,
	}
	dBody, _ := json.Marshal(devPayload)
	dReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("https://api.github.com/repos/%s/git/refs", repoFullName), bytes.NewReader(dBody))
	dReq.Header.Set("Authorization", "Bearer "+token)
	dReq.Header.Set("Accept", "application/vnd.github+json")
	dReq.Header.Set("Content-Type", "application/json")
	dResp, err := httpClient.Do(dReq)
	if err == nil {
		if dResp.StatusCode == http.StatusUnprocessableEntity {
			// dev ref exists, update it
			dResp.Body.Close()
			devPatchReq, _ := http.NewRequestWithContext(ctx, http.MethodPatch, fmt.Sprintf("https://api.github.com/repos/%s/git/refs/heads/vibeeasy/dev", repoFullName), bytes.NewReader(pBody))
			devPatchReq.Header.Set("Authorization", "Bearer "+token)
			devPatchReq.Header.Set("Accept", "application/vnd.github+json")
			devPatchReq.Header.Set("Content-Type", "application/json")
			devPatchResp, _ := httpClient.Do(devPatchReq)
			if devPatchResp != nil {
				devPatchResp.Body.Close()
			}
		} else {
			dResp.Body.Close()
		}
	}

	// 8. Ensure is_template = true
	patchRepoPayload := map[string]any{"is_template": true}
	prBody, _ := json.Marshal(patchRepoPayload)
	prReq, _ := http.NewRequestWithContext(ctx, http.MethodPatch, fmt.Sprintf("https://api.github.com/repos/%s", repoFullName), bytes.NewReader(prBody))
	prReq.Header.Set("Authorization", "Bearer "+token)
	prReq.Header.Set("Accept", "application/vnd.github+json")
	prReq.Header.Set("Content-Type", "application/json")
	prResp, err := httpClient.Do(prReq)
	if err != nil {
		fmt.Fprintf(os.Stderr, "set is_template failed: %v\n", err)
		os.Exit(1)
	}
	defer prResp.Body.Close()
	if prResp.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(prResp.Body)
		fmt.Fprintf(os.Stderr, "set is_template returned %d: %s\n", prResp.StatusCode, string(b))
		os.Exit(1)
	}

	// 9. Verify
	verReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("https://api.github.com/repos/%s", repoFullName), nil)
	verReq.Header.Set("Authorization", "Bearer "+token)
	verReq.Header.Set("Accept", "application/vnd.github+json")
	verResp, err := httpClient.Do(verReq)
	if err != nil {
		fmt.Fprintf(os.Stderr, "verify failed: %v\n", err)
		os.Exit(1)
	}
	defer verResp.Body.Close()
	var verResult struct {
		FullName   string `json:"full_name"`
		IsTemplate bool   `json:"is_template"`
	}
	_ = json.NewDecoder(verResp.Body).Decode(&verResult)
	fmt.Printf("==> SUCCESS: %s initialized. IsTemplate=%v\n", verResult.FullName, verResult.IsTemplate)
}
