# Mikasa Pet · dsh-mikasa-pet

English | [中文](./README.md)

A pixel desktop pet for DeepSeek Harness (DSH) on desktop. The character is Mikasa Ackerman from *Attack on Titan*.

She mounts into DSH's `shell.overlay` slot and stays decoupled from the main UI: draggable, pattable, blinks, gets dizzy, talks, can chat with you using whichever model you currently have selected (spending your own tokens), and shows today's token usage in real time.

![Normal form](preview-normal.png)

![Head pats / focus timer / edge snapping](preview-features.png)

---

## Install

```bash
# 1. Put it into the profile's node_modules (or `pnpm link` it from the workspace)
git clone <this-repo> dsh-mikasa-pet

# 2. Add a file: dependency and a bundles entry to the profile's package.json
#    C:\Users\<you>\.dsh\profiles\desktop\package.json
{
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "dsh-mikasa-pet"] } },
  "dependencies": { "dsh-mikasa-pet": "file:D:/path/to/dsh-mikasa-pet" }
}

# 3. Restart DSH (the host half must reload); the client bundle follows on its own
```

She appears in the bottom-right corner. If she will not move or will not show, see [Troubleshooting](#troubleshooting).

## Usage

| Action | Result |
| --- | --- |
| Drag | Moves her; releasing has inertia and she slides back after hitting the viewport edge |
| Click upper half | Head pat: blush + hearts |
| Click middle | Scarf / expression reaction |
| Click lower half | Body reaction, says a line |
| Double click | Sleep / wake (`z Z`) |
| Wheel | Zoom 30%–100% |
| Right click | Menu: focus timer, zoom, sleep, today's usage, chat, warmth, reset to corner, hide |
| Capsule above her head | "Today xxx" opens the usage breakdown; "Chat" opens the chat panel |

**Chat** goes through the host route `/api/mikasa-pet.chat` using the model you currently have selected in DSH, so it spends your own tokens and the panel shows what this exchange cost. Only the last 12 messages are sent, so context cannot grow without bound.

**Warmth** (right-click menu, 0–4) only changes tone: 0 is cold, 2 is the default, 4 is warm. The persona stays the same — raising it does not turn her into a different character.

**Focus timer**: 25 / 50 minute count-up, notifies on finish, and can chain into a 5 minute break. She keeps talking normally while it runs.

## Persona

- To her, you are **Eren** — but she never says your name. Not once.
- One thought is enough; no repeated deliberation (this rule decides latency: a deliberating model went from 60 s back down to 1.5 s).
- Never dismissive: no two-word replies like "Mm." or "I'm here." Default 20–40 characters, up to 60 when a topic needs room.
- She does not admit to being an AI and never discusses models or systems.

The full prompt is `MIKASA_SYSTEM` in `index.js` and can be edited directly; `WARMTH_PATCH` is the modifier appended per warmth level.

## Implementation notes

- **Two halves**: `index.js` is the host half (a cordis plugin registering three routes); `client.template.js` is the browser half (`window.__ModuleLoader__.load` + `ctx.slots.register`).
- **Build**: `node build.cjs` inlines `sprites/*.png` as base64 into `client.js`, so the artifact is a single file with no external dependencies.
- **Routes** (host):

  | Route | Method | Purpose |
  | --- | --- | --- |
  | `/api/mikasa-pet.usage` | GET | Scan `~/.dsh/sessions` and total today's / yesterday's tokens |
  | `/api/mikasa-pet.chat` | POST | Generate one reply with the current model |
  | `/api/mikasa-pet.diag` | POST | Client black box, written to `diag.log` |

- **Upstream flakiness**: deliberating models occasionally burn the whole budget on reasoning and return an empty body. The host starts at 1500 tokens, retries at 3000 when the body is empty, and falls back to a canned line if it is still empty, returning `debug` alongside; each attempt also has a 20 s idle watchdog that kills and re-sends a stuck socket.
- **Art**: `sprites/bust-pixel.png` is the base, `face-*.png` are 146×84 face overlays (9 expressions: neutral / blink / happy / smug / blush / angry / surprise / sleep / dizzy). `make-dizzy.cjs` rebuilds the dizzy face from the blink face — the original eyes must be erased to skin colour before drawing the X, otherwise both show through.

## Troubleshooting

```bash
node check.cjs     # file health + the last startup chain (diag.log)
node sync.cjs      # sync build output into the profile, with zeroing and JSON validation
node selftest.cjs  # slot registration / render / interaction self-test
```

A healthy chain in `diag.log` is:

```
host-apply-start → host-apply-ok → host-routes-ready
bundle-exec → factory → inject → register → rendered → visible
```

Whichever link is missing is the problem: no `bundle-exec` means the host never served the bundle; `rendered` without `visible` means she ended up outside the viewport (she self-heals and logs a `selfheal` line).

Appending `?mikasa=reset` to the URL clears all local state (position / zoom / warmth / sleep / hidden). The desktop app has no address bar, so run `localStorage.clear()` in the console instead.

## Known limits

- Web platform only (`platform: "web"`); no native build.
- Chat history lives in memory and is gone after a refresh (capped at 60 messages).
- She lives inside the DSH window; she does not float on the desktop.
- There is exactly one of her on desktop: the shell is single-instance (`requestSingleInstanceLock`), has one main window and no "new window" entry, so clicking the icon again only focuses it. In the browser it is **one per tab** — the plugin mounts into the renderer's `shell.overlay` slot, so whoever renders gets one.

## Changelog

**0.1.1**

- Fix: the `finish` chunk read the wrong field. DSH sends `{ type: 'finish', reason: { kind, failure } }` while the code read `chunk.finish`, which is always `undefined` — an adapter failure does not throw, it only emits this terminal chunk, so the `finish.kind === 'error'` branch was dead code and every provider error was disguised as the canned line "…Mm."
- Fix: assistant history lacked the `source` metadata, so the second message always crashed. The assistant branch of `RequestMessage` requires `source`, and neither `toPiAssistant()` in `dsh-llm-pi-ai` nor `forAdapter()` in `dsh-llm` guards against null (`const source = message.source; if (source.replayState === undefined)`) → `TypeError: Cannot read properties of undefined (reading 'replayState')`. Supplying `{ kind: 'model', provider, model }` takes their intended `foreignAssistant()` degradation path (a provider-neutral history).
- New: the canned line is suffixed with the situation (`finish=` / `failure` / observed chunk-type counts / body length), visible directly in the chat box without digging through logs.
- New: `chat-ok` / `chat-error` / `chat-fallback` events written to `diag.log` with `seen` (chunk-type counts).

**0.1.0**

- Initial release: drag inertia / edge snapping / dizzy on wall impact, three hot zones, double-click sleep, wheel zoom, focus timer, today's usage, chat, warmth slider.
- Fix: a saved position from a larger window left her outside the viewport (clamped on mount plus 1.5 s viewport self-heal).
- Fix: the chat panel opened downward past the viewport bottom; its coordinate system moved from "relative to the body" to fixed viewport positioning, avoiding a second offset.
- Fix: hiding had no way back → a clickable "笠" button remains (and the hidden branch also renders `<style>`, otherwise the button loses its positioning).
- Fix: losing `pointerup` made her follow the cursor forever (added an `e.buttons` guard, plus pointercancel / lostpointercapture).
- Fix: the fallback DOM and the real component could mount at once (the real one arriving after the 4 s fallback) → the fallback is withdrawn as soon as the real one appears, and `ready()` is no longer fooled by the fallback.
- Fix: the host fully decompressed the session log on the main thread on every poll (13 MB → 524 ms measured) → incremental frame parsing, decoding only new frames (4 ms measured).
- Fix: exceptions from the third retry were swallowed into the canned line, disguising provider errors as her not wanting to talk.
- Fix: `mousemove` measured layout and re-rendered the whole tree every frame → rAF throttling plus sub-pixel filtering.
- Fix: error / timeout placeholders were fed back to the model as history; `messages` had no cap.
- Fix: after a line in `diag.log` exceeded the limit, line-based trimming never got it clean → added a byte-based fallback and capped each payload.

## License

MIT. Art assets are included for personal desktop decoration only.
