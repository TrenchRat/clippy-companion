# Clippy Companion

## Platform
Windows desktop companion, built with Electron.

## Stack
Delegated by user: Electron with vanilla HTML, CSS and JavaScript. Release connector: bundled official Codex runtime with app-isolated sign-in, or a recipient-supplied Anthropic API key. No local developer Claude Code or Codex authentication is reused.

## Users and purpose
A Windows desktop companion combining classic character animations with AI chat and visual, one-step-at-a-time help for visible applications.

## Confirmed commitments
Original Clippy character assets from a public source. Draggable desktop companion, classic Windows-style speech bubble. Windows first. Claude and Codex connections. The user requested a minimal chat UI with only a provider switch, no onboarding or extra options. Drag Clippy himself. Closing and reopening the dialogue must not move him.

## First version boundaries
The release supports chat and visual screen walkthroughs, with no calendar integration or autonomous desktop actions. Codex uses a bundled runtime and a recipient's isolated sign-in; Claude uses a recipient-supplied API key. Ordinary chat captures no screen. Walkthrough requests and Next send a monitor screenshot to the selected provider. Users click controls themselves. Every restart starts a fresh conversation. Account data is excluded from build artifacts. No system startup registration is configured.
