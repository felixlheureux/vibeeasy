That’s actually a really good size for the first beta.

20–30 CS/software people is enough to uncover a lot of real problems without creating support chaos. They’ll also be unusually good at distinguishing “the model did something dumb” from “the platform actually failed,” which is useful at this stage.

I’d treat that first release less like a launch and more like a **controlled private beta** with three goals:

* Can someone understand VibeEasy without you explaining it?
* Can an arbitrary LLM reliably build and resume a real app through MCP?
* Where does the workflow break: onboarding, project retrieval, Sandbox startup, coding, preview/HMR, checkpointing, deployment, or recovery?

The most valuable thing you can do before sending it out is make failures observable. For every important operation, you want enough structured telemetry to reconstruct:

```text
user signed in
→ created/opened app
→ MCP connected
→ workspace ensured
→ Sandbox ready in X ms
→ preview opened
→ files changed
→ checkpoint
→ deployment started
→ deployment succeeded/failed
```

Not invasive recording of their conversations—just platform events, durations and failures. Otherwise someone will tell you:

> “it stopped working”

and you’ll have no idea whether GitHub, Sandbox, OAuth, MCP, Vite, the LLM, or your own control plane was responsible.

I’d also create one Discord channel like:

```text
#vibeeasy-beta
```

and ask them to post the **exact prompt they gave the LLM + what they expected + what happened** when something goes wrong. That will be gold for improving the MCP descriptions and Skills.

And I would deliberately give them almost no instructions. Something like:

> Connect VibeEasy to ChatGPT/Claude/etc. and try building something you’d actually use. If you need me to explain how to use it, that itself is a bug.

That’s a much better test than giving them a five-page tutorial.

For the first week I’d watch a few metrics closely:

```text
time to first project
time to first live preview
Sandbox startup/recovery time
percentage of sessions that checkpoint successfully
deployment success rate
MCP/tool errors
browser/runtime errors the agent failed to resolve
number of duplicate projects accidentally created
orphaned resources caught by maintenance
```

And probably the most revealing metric:

> **How often does Félix have to intervene manually?**

If 25 friends use it and you only need to help two or three because of actual platform bugs, you’re in a very good place.

I’d also resist adding features during that first beta unless something is blocking usage. Collect the pain for a few days, then see which failures repeat. With 20–30 technical users, patterns should show up very quickly.

That first school beta is probably the point where VibeEasy stops being “your architecture” and starts becoming an actual product.
