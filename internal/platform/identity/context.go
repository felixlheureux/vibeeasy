package identity

import (
	"context"

	"github.com/vibeeasy/platform/internal/apperror"
)

type actorContextKey struct{}

// WithActor stores the authenticated Actor in the context.
func WithActor(ctx context.Context, actor Actor) context.Context {
	if ctx == nil {
		ctx = context.Background()
	}
	return context.WithValue(ctx, actorContextKey{}, actor)
}

// ActorFromContext extracts the Actor from context, or returns CodeUnauthorized if absent.
func ActorFromContext(ctx context.Context) (Actor, error) {
	if ctx != nil {
		if actor, ok := ctx.Value(actorContextKey{}).(Actor); ok && actor.ID != "" {
			return actor, nil
		}
	}
	return Actor{}, apperror.New(apperror.CodeUnauthorized, "authentication required")
}

// MustActorFromContext extracts the Actor from context or panics if absent.
func MustActorFromContext(ctx context.Context) Actor {
	actor, err := ActorFromContext(ctx)
	if err != nil {
		panic(err)
	}
	return actor
}
