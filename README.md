# round-videos-tg-bot

A small Telegram bot that turns any video you send it into a round video message — the "video note" format that plays inline as a circle.

Built with [Bun](https://bun.sh) and [grammY](https://grammy.dev), with `ffmpeg` doing the heavy lifting.

## Features

- Accepts videos, video notes, animations (GIFs), and video documents
- Center-crops to a square and scales to 384×384 — the format Telegram expects for video notes
- Trims to 60 seconds (Telegram's hard limit for the format)
- Re-encodes audio so the result plays everywhere
- Streams a `record_video_note` chat action while it works, so the user sees activity

## Requirements

- [Bun](https://bun.sh) ≥ 1.0
- [ffmpeg](https://ffmpeg.org/) on your `PATH`
- A bot token from [@BotFather](https://t.me/BotFather)

## Quick start

```bash
bun install
cp .env.example .env
# put your BOT_TOKEN into .env
bun run dev
```

`bun run start` runs the bot once; `bun run dev` runs it with `--watch` for live reload.

## Configuration

| Variable    | Required | Description                        |
| ----------- | -------- | ---------------------------------- |
| `BOT_TOKEN` | yes      | Telegram bot token from @BotFather |

Bun loads `.env` automatically — no `dotenv` package needed.

## How it works

1. The bot receives a video via long polling.
2. It downloads the file from Telegram's CDN to a per-request temp directory.
3. `ffmpeg` center-crops to a square, scales to 384×384, trims to 60s, and re-encodes to H.264 + AAC with `+faststart` for instant playback.
4. The result is sent back as a video note.
5. The temp directory is removed in a `finally` block, regardless of outcome.

## Limits

- **20 MB** — Telegram's Bot API can't download files larger than this without a self-hosted Bot API server. The bot rejects bigger files with a friendly message.
- **60 seconds** — Telegram caps video notes at one minute; longer clips are truncated by `ffmpeg`.

## Deployment

Any host with Bun and ffmpeg works. The simplest setup is a long-lived process under `systemd`, `pm2`, or `tmux`. A minimal systemd unit:

```ini
[Unit]
Description=Round Videos Telegram Bot
After=network-online.target

[Service]
WorkingDirectory=/opt/round-videos-tg-bot
EnvironmentFile=/opt/round-videos-tg-bot/.env
ExecStart=/home/youruser/.bun/bin/bun run src/index.ts
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

## Project layout

```
src/
  index.ts     bot wiring, message handling, file I/O
  convert.ts   ffmpeg invocation
```

## License

MIT — see [LICENSE](./LICENSE).
