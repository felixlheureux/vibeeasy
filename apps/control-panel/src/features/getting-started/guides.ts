export interface AssistantGuide {
  id: string;
  name: string;
  intro: string;
  availability: string;
  steps: readonly string[];
  openUrl?: string;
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
      "Requires access to developer mode. Availability depends on your account and workspace policy. If it is unavailable, try Claude or another assistant below.",
    steps: [
      "In ChatGPT on the web, open Settings → Security and login and enable Developer mode.",
      "Open Plugins, select the plus button, and name the connection VibeEasy. Under Connection, enter the connection URL below.",
      "Create the connection, sign in to VibeEasy (or sign up with your admitted email) when asked, and review the requested permissions.",
      "Start a chat and add VibeEasy from the tools menu before sending your prompt.",
    ],
    openUrl: "https://chatgpt.com/plugins",
    source: "https://developers.openai.com/plugins/deploy/connect-chatgpt",
    reviewedAt: "2026-10-01",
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
    reviewedAt: "2026-10-01",
  },
  {
    id: "gemini",
    name: "Gemini",
    intro: "Add VibeEasy as a custom app in Gemini on the web.",
    availability:
      "Google currently requires a personal account, age 18 or over, US location, English and Keep Activity on. Work and school accounts are unavailable. If you do not meet these requirements or cannot see Custom apps, choose another assistant.",
    steps: [
      "On the Gemini website, open Settings → Connected Apps (sometimes under Personal Intelligence).",
      "Under Custom apps, choose Add a custom app and paste the connection URL below.",
      "Choose Next and follow the sign-in and authorization instructions for VibeEasy.",
      "In your chat, type @ and select VibeEasy before sending your prompt.",
    ],
    openUrl: "https://gemini.google.com",
    source: "https://support.google.com/gemini/answer/17209137",
    reviewedAt: "2026-10-01",
  },
  {
    id: "other",
    name: "Other",
    intro: "Use another AI assistant that can connect to online tools.",
    availability:
      "It must support remote connections, VibeEasy sign-in, and tools that create and edit Projects. A search-only integration cannot build an app. If your assistant cannot do this, choose another guide.",
    steps: [
      "Find your assistant’s instructions for adding a remote tool connection.",
      "Add VibeEasy using the connection URL below and the assistant’s sign-in flow.",
      "Authorize VibeEasy, enable its tools in your conversation, then send your prompt.",
    ],
    source:
      "https://modelcontextprotocol.io/specification/2025-11-25/basic/transports",
    reviewedAt: "2026-10-01",
  },
];

// Plain text aligned with Task 158's server playbook. Copying never executes it.
export const entryPrompt =
  "Help me use VibeEasy. If I have not named a Project or asked for a new app, check my Projects and help me choose whether to continue or start one. Ask only missing questions that matter to the first useful version. Read PROJECT.md and relevant source when continuing; build and verify a useful increment, update the brief, save it, and show the actual preview.";
