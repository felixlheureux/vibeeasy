package http

import (
	"strconv"

	"github.com/labstack/echo/v5"
)

// PaginationParams contains parsed cursor pagination parameters.
type PaginationParams struct {
	Limit         int    `query:"limit"`
	StartingAfter string `query:"starting_after"`
}

// ParsePagination extracts limit and starting_after from the request query.
func ParsePagination(c *echo.Context) PaginationParams {
	limit := 20
	if limitStr := c.QueryParam("limit"); limitStr != "" {
		if parsed, err := strconv.Atoi(limitStr); err == nil && parsed > 0 {
			if parsed > 100 {
				parsed = 100
			}
			limit = parsed
		}
	}

	return PaginationParams{
		Limit:         limit,
		StartingAfter: c.QueryParam("starting_after"),
	}
}

// ListEnvelope represents a standard Stripe-like paginated list response.
type ListEnvelope[T any] struct {
	Object  string `json:"object"`
	Data    []T    `json:"data"`
	HasMore bool   `json:"has_more"`
	URL     string `json:"url"`
}

// NewListEnvelope formats a slice into a ListEnvelope.
func NewListEnvelope[T any](data []T, hasMore bool, requestURL string) ListEnvelope[T] {
	if data == nil {
		data = []T{}
	}
	return ListEnvelope[T]{
		Object:  "list",
		Data:    data,
		HasMore: hasMore,
		URL:     requestURL,
	}
}
