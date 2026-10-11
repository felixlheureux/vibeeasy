import { buildProjectPrompt } from "./project-prompt";
export interface AssistantGuide {
  id: string;
  name: string;
  intro: string;
  availability: string;
  steps: readonly string[];
  openUrl?: string;
  openLabel?: string;
  source: string;
  reviewedAt: string;
}

/** Setup guidance is documented capability, not tested VibeEasy interoperability. */
export const assistantGuides: readonly AssistantGuide[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    intro: "Add VibeEasy to the tools ChatGPT can use.",
    availability:
      "Use ChatGPT on the web. Account and workspace policies apply to custom MCP servers. If Add custom MCP server is unavailable, choose another assistant.",
    steps: [
      "Open Plugins in ChatGPT on the web. Select the plus button → Add custom MCP server.",
      "Name it VibeEasy, add a description and enter the URL below under Connection.",
      "Configure sign-in, review the warning and permissions, and choose Create as a plugin. Authorize with your VibeEasy account.",
      "Install the connection as a plugin. On the ChatGPT homepage, switch from Chat to Work, start a new Work chat, type @ and select VibeEasy before sending your prompt.",
    ],
    openUrl: "https://chatgpt.com/plugins",
    openLabel: "Open ChatGPT Plugins",
    source: "https://developers.openai.com/plugins/deploy/connect-chatgpt",
    reviewedAt: "2026-10-11",
  },
  {
    id: "claude",
    name: "Claude",
    intro: "Add VibeEasy as a custom connector in Claude.",
    availability:
      "Custom connectors are documented for Free, Pro, Max, Team and Enterprise. Free accounts have a one-connector limit; organization accounts may need an owner to add it first.",
    steps: [
      "Open Customize → Connectors in Claude. Choose Add, then Add custom connector. Organization owners use Organization settings → Connectors → Add → Custom → Web.",
      "Name it VibeEasy, paste the connection URL below, and continue.",
      "Review the detected authentication settings. Choose Sign in now and complete VibeEasy sign-in and authorization.",
      "In a chat, use the plus menu → Connectors to enable VibeEasy before sending your prompt.",
    ],
    openUrl: "https://claude.ai",
    source:
      "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
    reviewedAt: "2026-10-11",
  },
  {
    id: "gemini",
    name: "Gemini",
    intro:
      "Use VibeEasy in a Gemini Spark task. These steps cover Spark, rather than an ordinary Gemini chat.",
    availability:
      "Custom apps currently require a personal Google account, age 18 or over, US location, English and Keep Activity on. Spark also requires a Google AI Pro or Ultra subscription. Work and school accounts are unavailable. Outside the US (including Canada), or if Spark or Custom apps is unavailable, choose another assistant.",
    steps: [
      "On the Gemini website, open Settings → Connected Apps (sometimes under Personal Intelligence).",
      "Under Custom apps, choose Add a custom app and paste the connection URL below.",
      "Choose Next and follow the sign-in and authorization instructions for VibeEasy.",
      "Choose Switch to Spark in the sidebar. Describe your task, type @ and select VibeEasy before sending your prompt.",
    ],
    openUrl: "https://gemini.google.com",
    source: "https://support.google.com/gemini/answer/17209137",
    reviewedAt: "2026-10-11",
  },
  {
    id: "other",
    name: "Other",
    intro: "Use another AI assistant that can connect to online tools.",
    availability:
      "It must support remote connections, VibeEasy sign-in, and tools that inspect and edit Projects. A search-only integration cannot build an app. If your assistant cannot do this, choose another guide.",
    steps: [
      "Find your assistant’s instructions for adding a remote tool connection.",
      "Add VibeEasy using the connection URL below and the assistant’s sign-in flow.",
      "Authorize VibeEasy, enable its tools in your conversation, then send your prompt.",
    ],
    source:
      "https://modelcontextprotocol.io/specification/2025-11-25/basic/transports",
    reviewedAt: "2026-10-09",
  },
];

export type GuideCategory = "start" | "build" | "live";
export interface PromptRecipe {
  readonly id: string;
  readonly category: GuideCategory;
  readonly title: string;
  readonly description: string;
  readonly prompt: string;
}

/** Product copy only: copying a recipe never runs it or grants authorization. */
const entryCreationPrompt = buildProjectPrompt({ name: "<name>" });

export const promptRecipes = [
  {
    id: "first-app",
    category: "start",
    title: "Start your first app",
    description:
      "Create your Project in the dashboard, then copy its handoff prompt into your connected assistant. Replace <name> below to continue an existing Project.",
    prompt: entryCreationPrompt,
  },
  {
    id: "find-project",
    category: "build",
    title: "Find a Project to continue",
    description: "Use this if you are unsure of the name.",
    prompt:
      "Show me my VibeEasy Projects and help me choose which one to continue.",
  },
  {
    id: "continue-project",
    category: "build",
    title: "Continue an existing Project",
    description:
      "Replace <name> with the Project name shown in your dashboard.",
    prompt:
      'Continue working on my VibeEasy Project "<name>".\nRead the Project brief and current app first, then ask me what I want to change.',
  },
  {
    id: "new-project",
    category: "build",
    title: "Start a new Project",
    description:
      "Create it in the dashboard, copy the handoff prompt, then let your assistant continue the existing Project.",
    prompt: entryCreationPrompt,
  },
  {
    id: "make-change",
    category: "build",
    title: "Ask for a change",
    description:
      "Replace <name> and <what I want changed> with your own details.",
    prompt:
      'Open my VibeEasy Project "<name>" and change <what I want changed>.\nKeep the Working app usable while you work and tell me when the change is ready to review.',
  },
  {
    id: "review-working",
    category: "build",
    title: "Review your Working app",
    description:
      "Open your Project in the dashboard and choose Working. Try the parts you asked to change.",
    prompt:
      'Show me the Working app for my VibeEasy Project "<name>" and help me review the latest changes.',
  },
  {
    id: "check-live",
    category: "live",
    title: "Check whether an update is live",
    description:
      "A saved update can still be updating. Ask your assistant to check the result.",
    prompt:
      'Check whether the latest version of "<name>" is live.\nIf it is still updating or failed, explain that in plain language.',
  },
] as const satisfies readonly PromptRecipe[];

export const guideHelp = [
  {
    id: "missing-project",
    title: "I cannot find my Project",
    answer:
      "Open Projects, clear your search and include archived Projects. Check you signed in with the same account you authorized in your assistant. If you are still unsure, use Find a Project to continue above.",
  },
  {
    id: "resting",
    title: "My Working app is resting",
    answer:
      "Working rests when you are not using it. Continue building in your AI assistant and ask it to show the Working app; it will start it when needed. Then refresh Working app status in the dashboard.",
  },
  {
    id: "not-updated",
    title: "My app did not update",
    answer:
      "Check whether you are looking at Working or Live. Working shows development changes; Live shows the last successful release. If Working looks right, ask your assistant to save and release it, then use Check whether an update is live above. A failed update leaves the previous Live version available.",
  },
  {
    id: "new-chat",
    title: "I changed chats or computers",
    answer:
      "Connect and authorize VibeEasy with the same account, then use Continue an existing Project above. Your assistant can read the saved Project brief and app; it does not need the old conversation. Changes since the last completed save can be lost, so ask to save and release stable work before leaving.",
  },
] as const;
