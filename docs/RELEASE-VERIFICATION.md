# Release verification — October 17, 2026

- Windows x64 NSIS installer built locally with Electron Builder 26.15.3 and Electron 42.11.15.
- Sixteen unit tests passed, including inherited credential stripping, key encryption boundaries, Claude text/image request construction, API error redaction, fresh conversation state, guide target validation and screen positioning.
- Source smoke test passed with both providers disconnected despite this Windows user's existing Codex and Claude sign-ins.
- Packaged executable smoke test passed using a clean temporary profile: both providers disconnected, bundled Codex executable detected, Windows encryption tested with a dummy key, provider switch functional, character mouse dragging functional, dialogue toggle does not move the character, character assets loaded.
- ASAR inventory contains only node_modules, LICENSE, THIRD-PARTY-NOTICES.md, assets, package.json and src. No auth.json, companion.json, .secret files, .env files, screenshots, test outputs, logs or research files were included.
- Runtime data is written to the recipient's profile, never into the application archive or install folder. Source-copy profile data is excluded by the build allowlist.
- No developer account was used to generate responses or perform browser login during release validation. Tests used only dummy Claude keys and a mock HTTP transport; the packaged app was confirmed disconnected.

## Limits

The installer is unsigned. Its packaged executable was tested without running the installer wizard or changing system shortcuts on the development computer. Successful recipient Codex browser sign-in and a billed Claude API response remain to be confirmed with a recipient's own account. Claude API keys do not use Claude subscription limits. Microsoft character assets retain their separate rights.

The inherited Electron Builder dependency tree reports eight moderate advisories; these are build-time dependencies excluded from the installed application. `npm audit --omit=dev` reported zero advisories for shipping dependencies. Review the full `npm audit` before publishing a tagged release. No update or publishing service was configured and nothing was uploaded to GitHub.
