# FORK INFO:
Added Gemini support. That's it.

<img src="assets/clippy/19-WAVE.webp" width="124" align="right" alt="Clippy waving hello">

# Clippy Companion

**An old friend. A new brain. And someone to show you where to click.**

Clippy is back on your Windows desktop, powered by **Codex or Claude**. Ask questions, work through ideas, or ask him to walk you through the app on your screen. He looks at what's visible, moves beside the relevant control, and tells you what to press next.

A small chat wrapper with nostalgia, personality, and a useful twist: **help that can point at your screen.**

[**Download for Windows**](https://github.com/KAZUyOTO/clippy-companion/releases/latest) · [Connection guide](#connect-your-own-assistant) · [Build from source](#build-from-source)

## The fun part: “Show me”

> “Hey Clippy, show me how to install plugins.”

With the app visible on Clippy's monitor:

1. Clippy takes a screenshot and asks your selected assistant for the next step.
2. He moves beside a visible control and highlights it.
3. You click the control yourself.
4. Press **Next**. He looks at the new screen and guides you from there.

Each step comes from a fresh screenshot, rather than a fixed tour with hard-coded button positions. That lets Clippy help across different apps, menus, and tasks without an app-specific integration. If he can't identify a control, he can ask you to bring it into view. Visual answers can still be wrong.

<img src="docs/images/screen-guide.png" width="360" alt="Clippy telling the user to click Enable Example Tools, with Next and End walkthrough controls">

*The walkthrough dialogue, shown with a controlled example app. Clippy also moves on the desktop and draws a click-through highlight around the target.*

Try asking:

- “Show me where to change settings.”
- “Where do I click to install a plugin?”
- “Walk me through connecting this app.”
- “What should I press next?”

**You stay in control.** Clippy guides; he doesn't click buttons, type into other apps, or install things for you. Press **End** or close the dialogue to stop the walkthrough. Regular chat doesn't capture your screen.

## What else can he do?

- Answer questions, explain things, brainstorm, and help plan your day.
- Switch between your own Codex and Claude connections.
- Hang out on your desktop with the original character animations.
- Let you drag him wherever you want. Closing his dialogue doesn't move him.
- Start a fresh conversation every time you restart him.

No dashboard, onboarding tour, or permanent settings panel. Once connected, it's a chat box and a provider switch. Next/End appear only during a walkthrough.

## Install

1. Open the [latest release](https://github.com/KAZUyOTO/clippy-companion/releases/latest).
2. Download **Clippy-Companion-Setup-0.2.0-x64.exe**.
3. Run the installer and launch **Clippy Companion** from your desktop or Start menu.
4. Connect either Codex or Claude below. You don't need both.

**Windows x64 only.** The installer includes Electron and the official Codex runtime. You don't need Node.js or a separate Codex installation to use it. This portfolio build is unsigned, so Windows may show an unknown-publisher warning. Installer checksums are included in the release.

## Connect your own assistant

No account, subscription, API key, or credits are supplied by this project. Everyone connects their own provider.

### Codex: sign in with your own account

1. Choose **Codex** from the dropdown.
2. Click **Sign in to Codex**.
3. Complete the official sign-in in your browser.
4. Return to Clippy and start chatting.

Codex manages its own authentication. Clippy uses an isolated account directory, so it doesn't silently reuse a separately installed Codex client, the developer's account, or inherited API keys. Your account's access and usage limits apply. See [Codex authentication](https://learn.chatgpt.com/docs/auth).

<img src="docs/images/connect-codex.png" width="320" alt="Clippy's first-run screen with a Sign in to Codex button and the Codex/Claude dropdown">

### Claude: use your own Anthropic API key

1. Choose **Claude** from the dropdown.
2. Get a key from the [Anthropic Console](https://platform.claude.com/settings/keys).
3. Paste it into Clippy's password field and click **Connect Claude**.
4. Start chatting. The first request checks whether your key and API access work.

Claude uses the **Anthropic API**, with its own credits and billing. A Claude chat subscription isn't the same as an API key. This release does not connect through Claude Code's subscription login. Your key is encrypted using Windows-backed credential protection and stays on your computer. The current API model is `claude-sonnet-5-5`.

### Change or disconnect an account

Right-click **Clippy himself** → **Connect accounts…**. Select a provider to replace its connection or disconnect it. Removing Clippy's Codex connection doesn't sign you out of another Codex installation. Removing an API key from Clippy doesn't revoke it at Anthropic.

## Everyday controls

| Action | How |
| --- | --- |
| Open or close the dialogue | Click Clippy |
| Move him | Drag Clippy himself |
| Send a message | Enter, or Send |
| Add a line break | Shift+Enter |
| Stop an answer | Stop |
| Continue a screen walkthrough | Click the target yourself, then Next |
| End a walkthrough | End, or close the dialogue |
| Bring him near your mouse | Alt+Shift+C |
| Hide, connect accounts, or quit | Right-click Clippy |
| Open after quitting | Desktop or Start-menu shortcut |

## Screens, chats, and credentials

- **No developer secrets are bundled.** The installer starts with both providers disconnected. Account files, personal chats, local configuration, logs, and test output are excluded from the package.
- **Chat stays in memory.** Restarting starts fresh. Clippy doesn't save conversation history locally; your provider's retention settings still apply.
- **Screen capture is request-based.** Walkthrough requests such as “show me” or procedural UI questions trigger one monitor screenshot; Next takes another. There is no continuous recording. The screenshot can include other visible windows on that monitor, so put only what you want help with in view.
- **Your selected provider receives the screenshot.** Temporary image files are deleted after the request. Ordinary chat sends the conversation without a screen capture.
- **Connections stay on your computer.** Codex credentials use `%APPDATA%/ClippyCompanion/codex`; Claude keys are encrypted in `%APPDATA%/ClippyCompanion/claude.secret`. The app never returns a stored key to the chat renderer.
- **No project-operated server.** Requests go directly to your chosen provider. No shared key, analytics backend, or remote-update service is configured.

Uninstalling preserves your preferences and connections. Disconnect accounts first if you want Clippy's local credentials removed; revoke keys or provider sessions through the provider's account settings.

## Troubleshooting

**I can't find Clippy.** Press Alt+Shift+C to bring him near your mouse. If you quit him, launch the desktop or Start-menu shortcut.

**The sign-in window closed or timed out.** Select Codex and try Sign in again. Clippy uses its own connection even if you already use Codex elsewhere.

**Claude rejected my key.** Check that it's an Anthropic API key with API access and credits. Reconnect through Clippy's right-click menu. Your Claude chat subscription alone isn't sufficient for this connector.

**Clippy points at the wrong place.** Keep the target app visible on his monitor and press Next for a fresh capture. He only sees screenshots, so window changes and ambiguous controls can confuse him.

**Does this work with every app?** It can interpret visible screens without an app-specific integration, but accuracy and usefulness depend on the UI and selected model. Protected or uncapturable windows may not work. This isn't a guarantee that every workflow can be guided.

**Can he click for me or access my calendar?** This version provides chat and visual guidance. It has no autonomous desktop actions or calendar connection.

## Build from source

Use **Windows x64** and **Node.js 24+**:

```sh
git clone https://github.com/KAZUyOTO/clippy-companion.git
cd clippy-companion
npm ci
npm start
```

Validate and build an installer:

```sh
npm test
npm run check
npm run smoke
npm run dist
node scripts/check-package.cjs
```

Output goes in `dist/`. `npm run build:dir` builds only the unpacked app. The GitHub Actions workflow can also build an installer and attach it as a workflow artifact. Downloadable application binaries live in **Releases**, not the Git source history.

The stack is Electron, plain HTML/CSS/JavaScript, a bundled official Codex runtime, and the Anthropic Messages API. Screen targets use validated normalized coordinates mapped to Windows logical screen coordinates; the highlight is a separate click-through window. [Architecture and verification](docs/RELEASE-VERIFICATION.md) describe the checks and current limits.

## Project status

This is a portfolio project: nostalgia and modern AI, built to be fun and useful. The chat and visual-guide foundations work; it isn't a claim to reproduce Office's original assistant engine.

Clean-profile source and packaged-app tests pass. The visual guide was tested with live Codex image responses against a controlled two-step example app. Claude request construction is covered by mock tests. Successful recipient sign-in and a billed Claude API response still need validation with a recipient's own account. See the [verification notes](docs/RELEASE-VERIFICATION.md).

## License and credits

Original application code is [MIT licensed](LICENSE). Clippy/Clippit and the original character artwork belong to Microsoft; the code license does not grant rights to that artwork. The public animation source and third-party notices are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

An unaffiliated personal project. Not an official Microsoft, OpenAI, or Anthropic product.
