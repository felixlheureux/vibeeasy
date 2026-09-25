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

Exactly. The target should be **maximum coding capability per token**, not “maximum number of tools.”

The biggest waste for an LLM is usually not executing commands—it’s having to repeatedly ingest huge files, giant `rg` outputs, full compiler logs, or rediscover project structure.

For VibeEasy I’d make the coding environment three layers:

```text
                     LLM
                      │
          ┌───────────┼────────────┐
          ▼           ▼            ▼
       Linux       Semantic     VibeEasy
       tools       intelligence platform
          │           │            │
       rg/sed       LSP          preview
       git          AST          checkpoint
       pnpm         types        lifecycle
       jq           refs         browser
```

The rule is:

> **Use Unix for manipulation and broad search. Use semantic tools when they can answer the question with dramatically less context.**

## The semantic surface should be tiny

I don't want 40 `code.*` tools.

For TypeScript initially, I think these six are enough:

| Tool               | Why it saves context                                      |
| ------------------ | --------------------------------------------------------- |
| `code.outline`     | Understand a file without reading 800 lines               |
| `code.definition`  | Jump directly to the real implementation                  |
| `code.references`  | Find semantic usages instead of dumping textual matches   |
| `code.hover`       | Get inferred type/signature without reading dependencies  |
| `code.diagnostics` | Get precise compiler/LSP errors without full `tsc` output |
| `code.rename`      | Safe semantic rename using LSP edits                      |

Everything else stays Linux:

```bash
rg
fd
sed
git diff
git status
pnpm test
pnpm exec tsc
ast-grep
jq
```

I would **not** create:

```text
code.read
code.findFiles
code.grep
code.gitDiff
code.runTests
code.replaceText
```

Those are just inferior Unix wrappers.

### `code.outline` is especially valuable

Suppose an agent encounters a 1,200-line file.

Bad workflow:

```text
workspace.read entire file
→ 15,000 tokens enter context
```

Better:

```text
code.outline("src/apps/service.ts")
```

returns:

```json
{
  "symbols": [
    {
      "kind": "class",
      "name": "AppsService",
      "range": [42, 382]
    },
    {
      "kind": "method",
      "name": "create",
      "range": [77, 184]
    },
    {
      "kind": "method",
      "name": "list",
      "range": [186, 241]
    },
    {
      "kind": "method",
      "name": "get",
      "range": [243, 301]
    }
  ]
}
```

Maybe 150 tokens.

Then:

```bash
sed -n '77,184p' src/apps/service.ts
```

Now the agent sees only what matters.

That can easily cut context consumption by an order of magnitude.

## Keep the language server warm

Don't execute a new TypeScript parser/compiler every time an LLM asks:

> Where is this defined?

Inside the Sandbox I'd have:

```text
/workspace/project
      │
      ├── Vite dev server
      │
      └── TypeScript language server
```

`workspace.ensure` would eventually make sure both are available.

The language server stays warm while the Sandbox is alive, so it already knows:

```text
project graph
tsconfig
imports
symbols
types
diagnostics
references
```

Then VibeEasy becomes a very thin semantic bridge:

```text
MCP code.definition
        ↓
VibeEasy
        ↓
LSP textDocument/definition
        ↓
tsserver/typescript-language-server
```

We're not inventing coding intelligence.

We're exposing existing language-server intelligence in a form optimized for agents.

And because we already liked **LSP `WorkspaceEdit` semantics** for the VibeEasy protocol, this fits extremely well with the architecture we've been developing.

## Results need aggressive output discipline

This is almost more important than the tools themselves.

`code.references` should **not** dump 300 chunks of source.

Return:

```json
{
  "total": 47,
  "references": [
    {
      "path": "src/apps/service.ts",
      "line": 92,
      "column": 18
    },
    {
      "path": "src/index.ts",
      "line": 146,
      "column": 27
    }
  ],
  "truncated": true,
  "cursor": "..."
}
```

Then the LLM decides which files/ranges matter.

Same with diagnostics.

Not:

```text
typescript compiler's gigantic 4,000-line output
```

but:

```json
{
  "errors": 2,
  "warnings": 1,
  "diagnostics": [
    {
      "path": "src/foo.ts",
      "line": 48,
      "column": 12,
      "code": "TS2345",
      "message": "Argument of type X is not assignable to Y"
    }
  ]
}
```

Give it:

```text
severity filter
path filter
limit
cursor
```

and sensible defaults.

### Diagnostics should also support changed-files mode

This would be extremely useful:

```text
code.diagnostics({
    scope: "changed"
})
```

meaning:

```text
git diff identifies changed TS files
        +
LSP diagnostics
        ↓
only relevant errors
```

The agent doesn't need 87 pre-existing warnings while changing one React component.

At a milestone it can still request:

```text
scope: "workspace"
```

or run:

```bash
pnpm exec tsc --noEmit
```

for the authoritative full check.

## Let the LLM progressively disclose context

The ideal workflow is:

```text
1. orient cheaply
2. narrow
3. inspect
4. edit
5. verify narrowly
6. verify broadly at milestones
```

For example:

```text
User:
"Add archive support to projects"

Agent:
apps.search("projects")
workspace.ensure(app)

# Understand repo cheaply
exec("find src -maxdepth 2 -type f | sort")

# Locate likely concept
exec('rg -n "Project" src')

# Understand one large file cheaply
code.outline("src/projects/service.ts")

# Jump to model definition
code.definition(...)

# Find affected callers
code.references(...)

# Read only needed ranges
exec("sed -n '80,155p' ...")

# Edit files
workspace.write(...)

# Immediate verification
code.diagnostics(scope="changed")

# Browser automatically updates through HMR

# Run focused tests
exec("pnpm vitest run src/projects/...")

# Inspect diff
exec("git diff --stat && git diff -- src/projects")

# Durable save
workspace.checkpoint()
```

That is a very high-efficiency coding loop.

---

There's another important distinction:

### Don't return source unless source is requested

For example `code.definition` should preferably return:

```json
{
  "path": "src/auth/session.ts",
  "range": {
    "start": 41,
    "end": 58
  }
}
```

not automatically return all 18 lines.

The LLM can then choose:

```bash
sed -n '35,65p' src/auth/session.ts
```

Why?

Because sometimes all the agent needed to know was:

> Oh, it's defined in `session.ts`.

Automatically injecting source wastes context.

This should be a VibeEasy-wide principle:

> **Tools return identifiers, metadata, locations and summaries by default. Content is opt-in.**

That also applies to:

```text
apps.list
workspace.logs
workspace.processes
code.references
database introspection
browser console
network requests
```

### Logs especially need this

Instead of:

```text
workspace.logs
→ 8,000 lines
```

default:

```json
{
  "process": "dev",
  "lines": [
    "15:32:08 ready on :5173",
    "15:32:18 hmr update /src/App.tsx"
  ],
  "truncated": true
}
```

with things like:

```text
tail
since
contains
severity
cursor
```

The user doesn't pay for an LLM to repeatedly reread noise.

---

## Browser intelligence is the next high-value layer

After LSP, I think browser inspection produces substantially more value than building additional code-search abstractions.

An agent making a UI needs to answer:

```text
Did it render?
Is the DOM correct?
Any console errors?
Did the API call fail?
What's actually visible?
```

So eventually:

```text
browser.inspect
browser.console
browser.network
browser.screenshot
```

is far more useful than inventing:

```text
workspace.search
workspace.grep
workspace.diff
```

because Linux already solves the latter beautifully.

Then the complete coding intelligence becomes:

```text
Linux
────────────────────────
text
files
git
build
tests
scripts

LSP
────────────────────────
symbols
types
definition
references
diagnostics
rename

Browser
────────────────────────
rendered app
DOM
console
network
visual state

VibeEasy
────────────────────────
app identity
Sandbox lifecycle
live preview
durability
deployment
```

That's a very clean boundary.

## And teach the agent how to use this efficiently

The MCP server instructions should explicitly include something like:

```text
CONTEXT EFFICIENCY

Prefer the smallest operation that answers the question.

- Use `rg`, `fd`, `sed`, and Git for ordinary text/filesystem work.
- Do not read whole large files when an outline or narrow range is enough.
- Use code.definition instead of broad text search when locating a symbol implementation.
- Use code.references when semantic references matter.
- Use code.diagnostics on changed files after edits.
- Request full-workspace diagnostics only at meaningful verification points.
- Avoid returning or reading generated files, lockfiles, node_modules, or large logs unless necessary.
- Prefer summaries/counts/locations first, then retrieve detailed content only when needed.
- Use the live preview to verify visual changes rather than repeatedly rebuilding the application.
```

That would make a generic LLM substantially better at VibeEasy even if it has never seen the platform before.

The larger philosophy I'd lock into VibeEasy is:

> **Progressive context disclosure.**
>
> Give the model the minimum information needed to decide what information it needs next.

That's probably one of the strongest architectural advantages you can build for an agent-first IDE. Compute is cheap; **model attention and context are the scarce resource.**
