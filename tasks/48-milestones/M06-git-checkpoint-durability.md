# Milestone 06: Git Checkpoint Ancestry Verification & Durability

## Status
**Completed**

## Objective
Guarantee remote checkpoint durability to GitHub without silent overwrite of diverged commits or phantom checkpoints.

## Architectural Invariants
1. **Ancestry Check**: Before pushing a checkpoint to GitHub, `GitManager.checkpoint` fetches `origin vibeeasy/dev` and runs `git merge-base --is-ancestor origin/vibeeasy/dev HEAD`.
2. **Fast-Forward Only**: Push is strictly fast-forward (`git push origin HEAD:vibeeasy/dev`). Force push is forbidden.
3. **Conflict Detection**: If remote has diverged or is ahead, `GitManager.checkpoint` aborts and throws an explicit `VibeEasyError("workspace.checkpoint_conflict")`.
4. **Post-Push Durability Verification**: After push, `git ls-remote origin vibeeasy/dev` is queried to confirm the remote ref SHA exactly matches local `HEAD`.

## Files Modified / Created
- [`apps/platform/src/sandbox/git.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/git.ts)
- [`apps/platform/src/sandbox/errors.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/errors.ts)
- [`apps/platform/src/sandbox/errors.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/errors.test.ts)
- [`apps/platform/tests/git-checkpoint.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/git-checkpoint.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/git-checkpoint.test.ts
```
