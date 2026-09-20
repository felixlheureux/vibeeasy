package apperror

// Code represents a stable, machine-readable platform error identifier.
type Code string

const (
	// Resource errors
	CodeAppNotFound            Code = "APP_NOT_FOUND"
	CodeWorkspaceNotFound      Code = "WORKSPACE_NOT_FOUND"
	CodeEnvironmentNotFound    Code = "ENVIRONMENT_NOT_FOUND"
	CodeArtifactNotFound       Code = "ARTIFACT_NOT_FOUND"
	CodeOperationNotFound      Code = "OPERATION_NOT_FOUND"
	CodeDeploymentNotFound     Code = "DEPLOYMENT_NOT_FOUND"
	CodeSecretNotFound         Code = "SECRET_NOT_FOUND"
	CodeDomainNotFound         Code = "DOMAIN_NOT_FOUND"
	CodeSourceWorkspaceNotFound Code = "SOURCE_WORKSPACE_NOT_FOUND"
	CodeSourceRevisionNotFound  Code = "SOURCE_REVISION_NOT_FOUND"
	CodePreviewNotFound         Code = "PREVIEW_NOT_FOUND"

	// State and operational conflicts
	CodeSourceRevisionConflict Code = "SOURCE_REVISION_CONFLICT"
	CodePreviewConflict        Code = "PREVIEW_CONFLICT"
	CodeEnvironmentBusy        Code = "ENVIRONMENT_BUSY"
	CodeInvalidState           Code = "INVALID_STATE"
	CodeArtifactNotReady       Code = "ARTIFACT_NOT_READY"
	CodeArtifactInvalid        Code = "ARTIFACT_INVALID"
	CodeDeploymentAlreadyActive Code = "DEPLOYMENT_ALREADY_ACTIVE"
	CodeDeploymentFailed       Code = "DEPLOYMENT_FAILED"
	CodeHealthCheckFailed      Code = "HEALTH_CHECK_FAILED"
	CodeMigrationFailed        Code = "MIGRATION_FAILED"
	CodeMigrationChecksumMismatch Code = "MIGRATION_CHECKSUM_MISMATCH"
	CodeDomainNotVerified      Code = "DOMAIN_NOT_VERIFIED"
	CodeDomainUnavailable      Code = "DOMAIN_UNAVAILABLE"
	CodeIdempotencyConflict    Code = "IDEMPOTENCY_CONFLICT"
	CodeIdempotencyPayloadMismatch Code = "IDEMPOTENCY_PAYLOAD_MISMATCH"
	CodeWorkspaceSlugAlreadyExists Code = "WORKSPACE_SLUG_ALREADY_EXISTS"
	CodeAppSlugAlreadyExists       Code = "APP_SLUG_ALREADY_EXISTS"
	CodeEnvironmentAlreadyExists   Code = "ENVIRONMENT_ALREADY_EXISTS"

	// Feature and configuration
	CodeEmailNotConfigured     Code = "EMAIL_NOT_CONFIGURED"
	CodePaymentsNotConfigured  Code = "PAYMENTS_NOT_CONFIGURED"
	CodeSpendingLimitReached   Code = "SPENDING_LIMIT_REACHED"
	CodeConfigurationError     Code = "CONFIGURATION_ERROR"

	// Provider errors
	CodeProviderUnavailable    Code = "PROVIDER_UNAVAILABLE"
	CodeProviderRateLimited    Code = "PROVIDER_RATE_LIMITED"

	// Request, auth, and validation
	CodeValidationFailed       Code = "VALIDATION_FAILED"
	CodeUnauthorized           Code = "UNAUTHORIZED"
	CodeForbidden              Code = "FORBIDDEN"
	CodeInvalidID              Code = "INVALID_ID"

	// Platform internal
	CodeInternal               Code = "INTERNAL"
)
