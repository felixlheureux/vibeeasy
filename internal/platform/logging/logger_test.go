package logging

import (
	"bytes"
	"context"
	"encoding/json"
	"strings"
	"testing"
)

func TestLogging_Redaction(t *testing.T) {
	buf := &bytes.Buffer{}
	logger := NewLogger("debug", "json", buf)

	logger.Info("user login attempt",
		"username", "felix",
		"password", "supersecret123",
		"api_token", "cf_pat_abc123",
		"authorization", "Bearer topsecret",
		"normal_field", "visible_value",
	)

	var record map[string]any
	if err := json.Unmarshal(buf.Bytes(), &record); err != nil {
		t.Fatalf("failed to parse JSON log record: %v\nOutput: %s", err, buf.String())
	}

	if record["normal_field"] != "visible_value" {
		t.Errorf("expected normal_field to be visible, got: %v", record["normal_field"])
	}

	if record["password"] != "[REDACTED]" {
		t.Errorf("expected password to be [REDACTED], got: %v", record["password"])
	}

	if record["api_token"] != "[REDACTED]" {
		t.Errorf("expected api_token to be [REDACTED], got: %v", record["api_token"])
	}

	if record["authorization"] != "[REDACTED]" {
		t.Errorf("expected authorization to be [REDACTED], got: %v", record["authorization"])
	}
}

func TestLogging_ContextPropagation(t *testing.T) {
	buf := &bytes.Buffer{}
	logger := NewLogger("info", "json", buf)

	ctx := WithLogger(context.Background(), logger)
	ctx = WithFields(ctx,
		AttrRequestID("req_0191eb10a2b3"),
		AttrWorkspaceID("wsp_0191eb10a2b4"),
		AttrAppID("app_0191eb10a2b5"),
	)

	ctxLogger := FromContext(ctx)
	ctxLogger.Info("operation started", AttrOperationID("op_0191eb10a2b6"))

	var record map[string]any
	if err := json.Unmarshal(buf.Bytes(), &record); err != nil {
		t.Fatalf("failed to parse JSON log: %v", err)
	}

	if record["request_id"] != "req_0191eb10a2b3" {
		t.Errorf("expected request_id req_0191eb10a2b3, got: %v", record["request_id"])
	}
	if record["workspace_id"] != "wsp_0191eb10a2b4" {
		t.Errorf("expected workspace_id wsp_0191eb10a2b4, got: %v", record["workspace_id"])
	}
	if record["app_id"] != "app_0191eb10a2b5" {
		t.Errorf("expected app_id app_0191eb10a2b5, got: %v", record["app_id"])
	}
	if record["operation_id"] != "op_0191eb10a2b6" {
		t.Errorf("expected operation_id op_0191eb10a2b6, got: %v", record["operation_id"])
	}
}

func TestLogging_TextFormat(t *testing.T) {
	buf := &bytes.Buffer{}
	logger := NewLogger("warn", "text", buf)

	logger.Debug("should not appear")
	logger.Warn("disk space low", "free_percent", 5)

	out := buf.String()
	if strings.Contains(out, "should not appear") {
		t.Errorf("expected debug log to be suppressed at warn level")
	}
	if !strings.Contains(out, "disk space low") {
		t.Errorf("expected warn log to appear in output: %s", out)
	}
}
