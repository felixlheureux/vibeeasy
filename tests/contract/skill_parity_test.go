package contract

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	mcpPlatform "github.com/vibeeasy/platform/internal/mcp"
)

func TestContract_SkillParity(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// 1. Initialize MCP server with empty config
	srv := mcpPlatform.NewServer(mcpPlatform.Config{})
	clientTransport, serverTransport := mcp.NewInMemoryTransports()

	serverCtx, serverCancel := context.WithCancel(ctx)
	defer serverCancel()

	go func() {
		_ = srv.Run(serverCtx, serverTransport)
	}()

	client := mcp.NewClient(&mcp.Implementation{Name: "skill-parity-client", Version: "1.0.0"}, nil)
	session, err := client.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatalf("failed to connect MCP client: %v", err)
	}
	defer session.Close()

	// 2. Fetch all registered tools via MCP protocol
	toolsResult, err := session.ListTools(ctx, nil)
	if err != nil {
		t.Fatalf("failed to list MCP tools: %v", err)
	}

	registeredTools := make(map[string]*mcp.Tool)
	for _, tool := range toolsResult.Tools {
		registeredTools[tool.Name] = tool
	}

	// 3. Read and parse agent/skill/SKILL.md
	repoRoot := findRepoRoot(t)
	skillPath := filepath.Join(repoRoot, "agent", "skill", "SKILL.md")
	skillBytes, err := os.ReadFile(skillPath)
	if err != nil {
		t.Fatalf("failed to read %s: %v", skillPath, err)
	}
	skillContent := string(skillBytes)

	// Extract table lines: | `tool.name` | Description | Key Parameters |
	toolTableRegex := regexp.MustCompile(`\|\s*` + "`" + `([a-z_]+(?:\.[a-z_]+)+)` + "`" + `\s*\|\s*([^|]+)\|\s*([^|]+)\|`)
	matches := toolTableRegex.FindAllStringSubmatch(skillContent, -1)

	if len(matches) == 0 {
		t.Fatalf("no MCP tools found in %s table", skillPath)
	}

	documentedTools := make(map[string]struct {
		description string
		parameters  string
	})

	for _, m := range matches {
		name := strings.TrimSpace(m[1])
		desc := strings.TrimSpace(m[2])
		params := strings.TrimSpace(m[3])
		documentedTools[name] = struct {
			description string
			parameters  string
		}{
			description: desc,
			parameters:  params,
		}
	}

	// 4. Assert all registered tools are documented in SKILL.md
	for toolName, tool := range registeredTools {
		doc, exists := documentedTools[toolName]
		if !exists {
			t.Errorf("registered MCP tool %q is MISSING from agent/skill/SKILL.md reference table", toolName)
			continue
		}

		if doc.description == "" {
			t.Errorf("tool %q in SKILL.md has an empty description", toolName)
		}

		// Verify schema properties match key parameters
		schema := parseSchema(tool.InputSchema)

		// Every required field in the input schema must be mentioned in the parameters column
		for _, req := range schema.Required {
			if !strings.Contains(doc.parameters, req) {
				t.Errorf("tool %q schema requires %q, but it is not documented in SKILL.md parameters column: %q",
					toolName, req, doc.parameters)
			}
		}
	}

	// 5. Assert all documented tools in SKILL.md are registered in MCP
	for docTool := range documentedTools {
		if _, exists := registeredTools[docTool]; !exists {
			t.Errorf("tool %q is documented in SKILL.md but NOT registered in MCP server", docTool)
		}
	}

	// 6. Enforce idempotency key requirement on mutating tools
	mutatingTools := []string{
		"apps.create",
		"artifacts.upload",
		"sandbox.deploy",
		"source.apply_changes",
		"preview.start",
		"preview.set_revision",
		"preview.reset",
		"preview.restart",
		"preview.stop",
	}
	for _, mTool := range mutatingTools {
		tool, ok := registeredTools[mTool]
		if !ok {
			t.Fatalf("expected mutating tool %q to be registered", mTool)
		}

		doc := documentedTools[mTool]
		if !strings.Contains(doc.parameters, "idempotency_key") {
			t.Errorf("mutating tool %q in SKILL.md must document 'idempotency_key'", mTool)
		}

		// Also check tool schema
		schema := parseSchema(tool.InputSchema)
		var hasIdem bool
		for _, r := range schema.Required {
			if r == "idempotency_key" {
				hasIdem = true
				break
			}
		}
		if !hasIdem {
			if _, ok := schema.Properties["idempotency_key"]; ok {
				hasIdem = true
			}
		}
		if !hasIdem {
			t.Errorf("mutating tool %q input schema must contain 'idempotency_key'", mTool)
		}
	}
}

type schemaInfo struct {
	Required   []string       `json:"required"`
	Properties map[string]any `json:"properties"`
}

func parseSchema(s any) schemaInfo {
	var info schemaInfo
	if s == nil {
		return info
	}
	data, err := json.Marshal(s)
	if err != nil {
		return info
	}
	_ = json.Unmarshal(data, &info)
	return info
}

func findRepoRoot(t *testing.T) string {
	t.Helper()
	dir, err := os.Getwd()
	if err != nil {
		t.Fatalf("getwd: %v", err)
	}

	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			t.Fatalf("could not find repo root with go.mod starting from %s", dir)
		}
		dir = parent
	}
}
