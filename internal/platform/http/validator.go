package http

import (
	"errors"
	"fmt"
	"strings"

	"github.com/go-playground/validator/v10"
	"github.com/vibeeasy/platform/internal/apperror"
)

// CustomValidator implements echo.Validator using go-playground/validator/v10.
type CustomValidator struct {
	validator *validator.Validate
}

// NewCustomValidator creates a CustomValidator instance.
func NewCustomValidator() *CustomValidator {
	return &CustomValidator{
		validator: validator.New(),
	}
}

// Validate validates the input struct and converts field errors into a structured apperror.
func (cv *CustomValidator) Validate(i any) error {
	if i == nil {
		return nil
	}

	err := cv.validator.Struct(i)
	if err == nil {
		return nil
	}

	var valErrs validator.ValidationErrors
	if errors.As(err, &valErrs) {
		fields := make(map[string]any, len(valErrs))
		for _, fe := range valErrs {
			fieldName := strings.ToLower(fe.Field())
			switch fe.Tag() {
			case "required":
				fields[fieldName] = "is required"
			case "min":
				fields[fieldName] = fmt.Sprintf("must be at least %s characters", fe.Param())
			case "max":
				fields[fieldName] = fmt.Sprintf("must be at most %s characters", fe.Param())
			default:
				fields[fieldName] = fmt.Sprintf("failed validation on rule '%s'", fe.Tag())
			}
		}

		appErr := apperror.New(
			apperror.CodeValidationFailed,
			"The request contains invalid fields.",
		).WithDetails(map[string]any{
			"fields": fields,
		})

		return appErr
	}

	return apperror.New(apperror.CodeValidationFailed, err.Error())
}
