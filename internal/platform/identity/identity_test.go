package identity

import (
	"context"
	"errors"
	"testing"

	"github.com/vibeeasy/platform/internal/apperror"
)

func TestDevAuth_ResolveBearerToken(t *testing.T) {
	t.Run("valid admin token in dev", func(t *testing.T) {
		actor, err := ResolveBearerToken("Bearer dev-admin-token", true)
		if err != nil {
			t.Fatalf("expected valid resolution, got error: %v", err)
		}
		if !actor.IsAdmin() {
			t.Error("expected actor to be admin")
		}
		if actor.Type != ActorTypeHuman {
			t.Errorf("expected human actor, got %s", actor.Type)
		}
	})

	t.Run("valid agent token in dev", func(t *testing.T) {
		actor, err := ResolveBearerToken("Bearer dev-agent-token", true)
		if err != nil {
			t.Fatalf("expected valid resolution, got error: %v", err)
		}
		if !actor.IsAgent() {
			t.Error("expected actor to be agent")
		}
		if !actor.IsAdmin() {
			t.Error("expected agent to have admin rights in dev")
		}
	})

	t.Run("missing header", func(t *testing.T) {
		_, err := ResolveBearerToken("", true)
		if err == nil || apperror.GetCode(err) != apperror.CodeUnauthorized {
			t.Errorf("expected CodeUnauthorized, got: %v", err)
		}
	})

	t.Run("malformed header", func(t *testing.T) {
		_, err := ResolveBearerToken("Basic 12345", true)
		if err == nil || apperror.GetCode(err) != apperror.CodeUnauthorized {
			t.Errorf("expected CodeUnauthorized, got: %v", err)
		}
	})

	t.Run("unknown token", func(t *testing.T) {
		_, err := ResolveBearerToken("Bearer random-bad-token", true)
		if err == nil || apperror.GetCode(err) != apperror.CodeUnauthorized {
			t.Errorf("expected CodeUnauthorized, got: %v", err)
		}
	})

	t.Run("dev tokens blocked in non-dev", func(t *testing.T) {
		_, err := ResolveBearerToken("Bearer dev-admin-token", false)
		if err == nil || apperror.GetCode(err) != apperror.CodeUnauthorized {
			t.Errorf("expected dev token to be rejected in non-dev, got: %v", err)
		}
	})
}

func TestDevAuth_ValidateOrigin(t *testing.T) {
	allowed := DefaultAllowedOrigins()

	t.Run("allowed origin localhost:5173", func(t *testing.T) {
		if err := ValidateOrigin("http://localhost:5173", allowed); err != nil {
			t.Errorf("expected valid origin, got error: %v", err)
		}
	})

	t.Run("empty origin passes (cli/curl/agent)", func(t *testing.T) {
		if err := ValidateOrigin("", allowed); err != nil {
			t.Errorf("expected empty origin to pass, got error: %v", err)
		}
	})

	t.Run("unauthorized malicious origin rejected", func(t *testing.T) {
		err := ValidateOrigin("http://evil.com", allowed)
		if err == nil || apperror.GetCode(err) != apperror.CodeForbidden {
			t.Errorf("expected CodeForbidden, got: %v", err)
		}
	})
}

func TestContext_Actor(t *testing.T) {
	actor := Actor{
		ID:          "usr_123",
		Type:        ActorTypeHuman,
		WorkspaceID: "wsp_123",
		Role:        "member",
	}

	ctx := WithActor(context.Background(), actor)

	extracted, err := ActorFromContext(ctx)
	if err != nil {
		t.Fatalf("expected ActorFromContext to succeed, got: %v", err)
	}
	if extracted.ID != actor.ID {
		t.Errorf("expected ID %s, got %s", actor.ID, extracted.ID)
	}

	// Missing actor returns CodeUnauthorized
	_, err = ActorFromContext(context.Background())
	if err == nil || apperror.GetCode(err) != apperror.CodeUnauthorized {
		t.Errorf("expected CodeUnauthorized for empty context, got: %v", err)
	}
}

func TestAuthorization_WorkspaceAccess(t *testing.T) {
	tenantActor := Actor{
		ID:          "usr_123",
		Type:        ActorTypeHuman,
		WorkspaceID: "wsp_tenant_a",
		Role:        "member",
	}

	t.Run("access own workspace succeeds", func(t *testing.T) {
		if err := AuthorizeWorkspaceAccess(tenantActor, "wsp_tenant_a"); err != nil {
			t.Errorf("expected access allowed, got: %v", err)
		}
	})

	t.Run("access foreign workspace returns CodeWorkspaceNotFound", func(t *testing.T) {
		err := AuthorizeWorkspaceAccess(tenantActor, "wsp_tenant_b")
		if err == nil {
			t.Fatal("expected error, got nil")
		}
		var appErr *apperror.Error
		if !errors.As(err, &appErr) || appErr.Code != apperror.CodeWorkspaceNotFound {
			t.Errorf("expected CodeWorkspaceNotFound, got: %v", err)
		}
	})

	t.Run("system actor can access any workspace", func(t *testing.T) {
		systemActor := NewSystemActor()
		if err := AuthorizeWorkspaceAccess(systemActor, "wsp_tenant_b"); err != nil {
			t.Errorf("expected system actor to access any workspace, got: %v", err)
		}
	})

	t.Run("access foreign child resource masks as child resource not found", func(t *testing.T) {
		err := AuthorizeResourceAccess(tenantActor, "wsp_foreign", "app", "app_456")
		if err == nil {
			t.Fatal("expected error, got nil")
		}
		var appErr *apperror.Error
		if !errors.As(err, &appErr) {
			t.Fatalf("expected apperror.Error, got %T", err)
		}
		if appErr.Code != apperror.CodeAppNotFound {
			t.Errorf("expected CodeAppNotFound, got: %v", appErr.Code)
		}
		if appErr.Message != "app 'app_456' not found" {
			t.Errorf("expected app 'app_456' not found, got: %s", appErr.Message)
		}
		// Confirm foreign workspace ID is NOT leaked in message or details
		if appErr.Details["resource"] != "app" || appErr.Details["id"] != "app_456" {
			t.Errorf("unexpected details: %v", appErr.Details)
		}
	})
}

func TestAuthorization_Roles(t *testing.T) {
	admin := Actor{ID: "usr_1", Role: "admin"}
	member := Actor{ID: "usr_2", Role: "member"}
	system := NewSystemActor()

	if err := AuthorizeAdmin(admin); err != nil {
		t.Errorf("expected admin to pass, got: %v", err)
	}
	if err := AuthorizeAdmin(system); err != nil {
		t.Errorf("expected system to pass, got: %v", err)
	}
	if err := AuthorizeAdmin(member); err == nil || apperror.GetCode(err) != apperror.CodeForbidden {
		t.Errorf("expected member to fail admin authorization, got: %v", err)
	}
}
