package cloudflare

import (
	"context"
	"fmt"
	"strings"

	cf "github.com/cloudflare/cloudflare-go/v4"
	"github.com/cloudflare/cloudflare-go/v4/d1"
	"github.com/google/uuid"
)

// EnsureDatabase provisions or retrieves a tenant's D1 database for the given app and environment.
func (c *SDKClient) EnsureDatabase(ctx context.Context, appID uuid.UUID, envName string) (string, error) {
	dbName := fmt.Sprintf("d1_vibeeasy_%s_%s", appID.String()[:8], envName)

	// List databases to check if it already exists
	list, err := c.client.D1.Database.List(ctx, d1.DatabaseListParams{
		AccountID: cf.F(c.accountID),
		Name:      cf.F(dbName),
	})
	if err != nil {
		return "", NormalizeError(err, false)
	}

	for _, db := range list.Result {
		if db.Name == dbName {
			return db.UUID, nil
		}
	}

	// Create new D1 database
	resp, err := c.client.D1.Database.New(ctx, d1.DatabaseNewParams{
		AccountID: cf.F(c.accountID),
		Name:      cf.F(dbName),
	})
	if err != nil {
		return "", NormalizeError(err, true)
	}

	return resp.UUID, nil
}

// ExecuteSQL executes raw SQL statements as a batch on a D1 database.
func (c *SDKClient) ExecuteSQL(ctx context.Context, databaseID string, statements []string) error {
	if len(statements) == 0 {
		return nil
	}

	combinedSQL := strings.Join(statements, ";\n")
	_, err := c.client.D1.Database.Query(ctx, databaseID, d1.DatabaseQueryParams{
		AccountID: cf.F(c.accountID),
		Sql:       cf.F(combinedSQL),
	})
	if err != nil {
		return NormalizeError(err, true)
	}

	return nil
}
