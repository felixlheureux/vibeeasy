package apperror

import (
	"encoding/json"
	"errors"
	"io"
	"strings"
	"testing"
)

func TestError_UnwrapAndInspection(t *testing.T) {
	underlying := io.EOF
	appErr := Wrap(CodeArtifactNotFound, "artifact not found in storage", underlying)

	// Test errors.Is
	if !errors.Is(appErr, io.EOF) {
		t.Error("expected errors.Is(appErr, io.EOF) to be true")
	}

	// Test errors.As
	var target *Error
	if !errors.As(appErr, &target) {
		t.Fatal("expected errors.As to match *Error")
	}
	if target.Code != CodeArtifactNotFound {
		t.Errorf("expected code %s, got %s", CodeArtifactNotFound, target.Code)
	}

	// Test GetCode
	if GetCode(appErr) != CodeArtifactNotFound {
		t.Errorf("expected GetCode to return %s, got %s", CodeArtifactNotFound, GetCode(appErr))
	}
	if GetCode(errors.New("raw error")) != CodeInternal {
		t.Errorf("expected raw error to return CodeInternal, got %s", GetCode(errors.New("raw error")))
	}

	// Test IsRetryable
	if IsRetryable(appErr) {
		t.Error("expected default error to not be retryable")
	}
	retryableErr := New(CodeProviderRateLimited, "rate limited").WithRetryable(true)
	if !IsRetryable(retryableErr) {
		t.Error("expected retryableErr to be retryable")
	}
}

func TestError_JSONSerialization(t *testing.T) {
	underlying := errors.New("underlying postgres connection reset")
	appErr := Wrap(CodeEnvironmentBusy, "A deployment is already running.", underlying).
		WithDetails(map[string]any{"active_operation_id": "op_0191eb10a2b6"})

	data, err := json.Marshal(appErr)
	if err != nil {
		t.Fatalf("failed to marshal error: %v", err)
	}

	jsonStr := string(data)
	if strings.Contains(jsonStr, "underlying postgres connection reset") {
		t.Errorf("security violation: underlying technical cause leaked in JSON: %s", jsonStr)
	}
	if !strings.Contains(jsonStr, "ENVIRONMENT_BUSY") {
		t.Errorf("expected code in JSON, got: %s", jsonStr)
	}
	if !strings.Contains(jsonStr, "op_0191eb10a2b6") {
		t.Errorf("expected details in JSON, got: %s", jsonStr)
	}
}

func TestError_Constructors(t *testing.T) {
	t.Run("NotFound", func(t *testing.T) {
		err := NotFound("app", "app_123")
		if err.Code != CodeAppNotFound {
			t.Errorf("expected %s, got %s", CodeAppNotFound, err.Code)
		}
		if err.Details["resource"] != "app" || err.Details["id"] != "app_123" {
			t.Errorf("details not set correctly: %v", err.Details)
		}
	})

	t.Run("Validation", func(t *testing.T) {
		fields := map[string]string{"slug": "must be lowercase"}
		err := Validation("invalid fields", fields)
		if err.Code != CodeValidationFailed {
			t.Errorf("expected %s, got %s", CodeValidationFailed, err.Code)
		}
		fieldMap, ok := err.Details["fields"].(map[string]string)
		if !ok || fieldMap["slug"] != "must be lowercase" {
			t.Errorf("validation details mismatch: %v", err.Details)
		}
	})

	t.Run("InvalidID", func(t *testing.T) {
		err := InvalidID("invalid id format")
		if err.Code != CodeInvalidID {
			t.Errorf("expected %s, got %s", CodeInvalidID, err.Code)
		}
	})
}
