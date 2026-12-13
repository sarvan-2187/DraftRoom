Draftroom as a desktop app for macOS, Windows and Linux: draft LinkedIn posts in your own voice, plan them on a calendar, approve each one, and let the app publish on schedule.

## New in 1.2.2

- **Carousels save to your data folder,** not just the browser. A deck now follows you between browsers and the desktop app, and big photos no longer hit the autosave limit. Studio shows "Saved" when it's done.
- **5 templates with ready-made backgrounds:** Glow, Riso, Concrete, Desk and Blueprint. 16 templates in total.
- **Snapping to other layers.** Edges and centres line up with other text, shapes and graphics as you drag. Hold Alt to place freely.
- **Long headlines no longer run into the text below.** Lines, cards and the body move down to make room, and the headline shrinks a little if the slide would overflow.

## Download

| System | File |
|---|---|
| **macOS** (Apple Silicon and Intel) | `Draftroom-…-universal.dmg` |
| **Windows** | `Draftroom Setup ….exe` |
| **Linux** | `Draftroom-….AppImage` or `draftroom-desktop_…_amd64.deb` |

`SHA256SUMS.txt` lists a checksum for every file.

## First launch

These builds aren't code-signed yet, so your system will warn you once:

- **macOS:** right-click Draftroom in Applications → **Open** → **Open**.
- **Windows:** on the SmartScreen prompt, **More info** → **Run anyway**.
- **Linux (AppImage):** `chmod +x Draftroom-*.AppImage`, then run it.

## Set up

A short tour walks you through these on first launch.

1. **AI engine:** open **Setup → AI engine**. If you're signed in to the `claude`, `codex`, `agy`, `copilot`, `opencode` or `grok` CLI on this computer, Draftroom uses that login. Otherwise add `ANTHROPIC_API_KEY`. Press **Test** to check it.
2. **LinkedIn:** tray icon → **Settings file**, add `LINKEDIN_ACCESS_TOKEN`, then **Restart server**. Tokens last about 60 days.
3. **Voice:** paste a few of your real posts under **Voice** so drafts sound like you.

## Good to know

- Posts publish only while Draftroom is running. Closing the window keeps it in the tray. Turn on **Start at login** if you schedule posts ahead.
- Your data stays on your computer: tray → **Open data folder**. It's plain JSON.
- About 290 MB of RAM with the window open, about 225 MB in the tray.
- Nothing is ever published unless you approved that post and its time.
