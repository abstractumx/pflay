---
name: verify-deeplink-screenshots
description: Headless Chrome --screenshot mis-paints pages that scroll to a #deep-link target; drive Chrome over CDP on localhost:3000 (127.0.0.1 never hydrates in next dev)
metadata:
  type: feedback
---

Plain `chrome --headless=new --screenshot=out.png <url>#case=x` paints the page offset (a black band on top, the shell
shifted down) whenever the page scrolls to its deep-link target: the window scrolls (`useHashParam` in
`app/business/parts.tsx` calls `scrollIntoView`), and `--screenshot` captures from the document top.

**Why:** hit on AE-029 (`/business/value-chain#case=…` and `/business/journey#op=…`): the first shots looked broken
although the page was fine.

**How to apply:** for any deep-linked route, or to exercise store actions before reporting, start Chrome with
`--headless=new --force-dark-mode --remote-debugging-port=9333 --user-data-dir=<scratchpad>/chrome-cdp about:blank`,
then a small Node script (Node 25 has global `fetch` and `WebSocket`): read `http://127.0.0.1:9333/json/list`, open the
page target's `webSocketDebuggerUrl`, send `Emulation.setDeviceMetricsOverride`, `Page.navigate`, wait ~5 s, then
`Runtime.evaluate` (click buttons, read state), `Input.insertText` after focusing an input (fires React `onChange`),
and `Page.captureScreenshot`. Kill Chrome after. Gotchas: `innerText` returns `hud-label` text uppercased
(CSS `text-transform`), so match case-insensitively; a `Page.navigate` is a full reload and resets both in-memory
stores. Use the dev server already running when there is one ([[pflay-verify-web]]), but always as
**`http://localhost:3000`, never `127.0.0.1`**: `next dev` binds to localhost and blocks the HMR websocket from the
127.0.0.1 origin (cross-origin dev protection, `allowedDevOrigins`), the console shows `WebSocket … /_next/hmr …
ERR_INVALID_HTTP_RESPONSE` and the page never hydrates: the server HTML paints fine, but clicks do nothing and `#hash`
params are never read (hit on the AE-029 verification, 2026-12-07). Check hydration before trusting a click:
`Object.getOwnPropertyNames(el).some(k => k.startsWith("__react"))` on a body element.
