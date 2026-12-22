# Electron, with the engine in a utility process

OpenLört is an Electron app. Its browser pane needs to drive pages through the Chrome DevTools
Protocol, which Electron's `webContents.debugger` gives without opening a remote-debugging port;
Tauri's macOS webview (WKWebView) has no equivalent. Electron also runs the Agent SDK and
`node:sqlite` in its own Node, so there is no second runtime to ship.

The work is split across processes so a crash in one leaves the window up: main owns windows,
native dialogs and the browser's views (Electron draws views only from main); an engine utility
process owns Claude Code sessions, the workspace and the store; a pty utility process owns the
terminal tabs' shells; the renderer is sandboxed with no Node and a strict content-security
policy, because it shows model output. The renderer talks to the engine, the pty process and the
browser over MessagePorts that main hands out, and the engine's browser tools reach the browser
over a port of their own, with every message validated against the zod schemas in
`src/shared/ports/`.

## Considered options

- **Tauri.** Smaller, but no CDP on macOS for the browser pane.
- **Everything in main.** Simpler, but one stuck SDK call or crash would freeze or take down the
  window.
