Yes — **for a lot of it, absolutely.** And for VibeEasy, that’s probably the right default.

A Linux Sandbox already gives the agent:

```text
rg
sed
awk
grep
find
git
cat
head
tail
wc
diff
patch
jq
pnpm
tsc
eslint
```

So the agent can already do:

```bash
rg "createUser" src/
sed -n '120,180p' src/routes/users.ts
git diff -- src/routes/users.ts
pnpm exec tsc --noEmit
```

That means we should **not build wrappers around everything just because we can**.

The question is more:

> Which operations are worth standardizing because they save context, reduce mistakes, or expose information shell tools don’t know?

That boundary matters.

For example, these are easy with Linux and don’t need much abstraction:

```text
workspace.read range
workspace.search text
workspace.diff
workspace.list
git status
```

The agent could just exec:

```bash
sed -n '120,180p' file.ts
rg "foo" src/
git diff
find src -maxdepth 2 -type f
```

So I would let it.

But Linux commands alone are weak for things like:

```text
find the real definition of this TypeScript symbol
find all semantic references
give me TypeScript diagnostics
rename this symbol safely
show only top-level declarations in this file
```

Because:

```text
rg createUser
```

finds text.

It does not know whether something is:

```text
a function definition
a variable
an import alias
a comment
a string
a property name
```

That’s where LSP becomes useful.

So the clean VibeEasy design is probably:

```text
Linux shell
= primary general-purpose coding environment

VibeEasy structured tools
= high-value semantic capabilities
```

For example:

```text
exec
  "rg ..."
  "sed ..."
  "git ..."
  "pnpm ..."
  "jq ..."

plus

code.definition
code.references
code.diagnostics
code.outline
```

That’s much better than wrapping every Unix command in an MCP tool.

It also keeps VibeEasy flexible. A capable coding agent already knows Linux extremely well.

There’s another advantage: shell commands compose beautifully.

An agent can do:

```bash
rg -n "useProjects" src \
  | head -20
```

or:

```bash
git diff --name-only \
  | xargs rg -n "TODO"
```

Trying to recreate Unix composability with a giant RPC surface would actually make the agent **less** capable.

So I’d give the agent a strong `workspace.exec` and make sure the Sandbox image includes a deliberate developer toolbox:

```text
git
ripgrep
fd
jq
curl
sed
awk
findutils
diffutils
patch
tree
node
pnpm
typescript
```

Possibly:

```text
ast-grep
```

too.

Then only build first-class VibeEasy operations where there’s real value.

I’d draw the line like this:

| Capability                  | Use Linux directly?      |
| --------------------------- | ------------------------ |
| Read specific lines         | Yes                      |
| Search text/regex           | Yes, `rg`                |
| List/find files             | Yes                      |
| Git diff/status/log         | Yes                      |
| Run tests/build             | Yes                      |
| JSON processing             | Yes, `jq`                |
| Structural AST search       | `ast-grep` CLI           |
| Definition lookup           | LSP                      |
| Semantic references         | LSP                      |
| Diagnostics                 | LSP                      |
| Safe rename                 | LSP                      |
| Browser DOM/console/network | VibeEasy browser service |
| Sandbox lifecycle           | VibeEasy                 |
| Checkpoint/push             | VibeEasy                 |
| App/runtime aggregate state | VibeEasy                 |

That gives you a really nice philosophy:

> **Don’t replace Linux. Augment Linux where the shell lacks semantic or platform context.**

And honestly, that probably makes the system simpler than what I described previously. You may only need a few extra code-intelligence primitives on top of `workspace.exec`, not a large `workspace.*` API.
