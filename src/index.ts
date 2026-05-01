import { Bot, InputFile, GrammyError, HttpError } from "grammy";
import type { Context } from "grammy";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { convertToRoundVideo, ROUND_SIZE } from "./convert.ts";

const TOKEN = Bun.env.BOT_TOKEN;
if (!TOKEN) throw new Error("BOT_TOKEN missing in .env");

// Telegram Bot API getFile cap (without a self-hosted Bot API server)
const MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024;

const WELCOME =
  "Send me a video (≤ 60s, ≤ 20 MB) and I'll turn it into a round video message.\n\n" +
  "Пришли видео (≤ 60с, ≤ 20 МБ) — отвечу кружочком.";

const bot = new Bot(TOKEN);

bot.command(["start", "help"], (ctx) => ctx.reply(WELCOME));

type AnyVideo = {
  file_id: string;
  file_size?: number;
};

function pickVideo(ctx: Context): AnyVideo | undefined {
  const m = ctx.message;
  if (!m) return undefined;
  if (m.video) return m.video;
  if (m.video_note) return m.video_note;
  if (m.animation) return m.animation;
  if (m.document && m.document.mime_type?.startsWith("video/")) return m.document;
  return undefined;
}

async function handleVideo(ctx: Context): Promise<void> {
  const src = pickVideo(ctx);
  if (!src) return;

  if (!src.file_size || src.file_size > MAX_DOWNLOAD_BYTES) {
    await ctx.reply(
      "That video is over 20 MB — Telegram's Bot API can't download files larger than that. Please send a smaller clip.",
    );
    return;
  }

  const workDir = join(tmpdir(), "round-bot", crypto.randomUUID());
  const inPath = join(workDir, "in");
  const outPath = join(workDir, "out.mp4");

  let actionTimer: ReturnType<typeof setInterval> | undefined;
  try {
    await mkdir(workDir, { recursive: true });

    // keep the "recording video note" indicator alive while we work
    await ctx.replyWithChatAction("record_video_note");
    actionTimer = setInterval(() => {
      ctx.replyWithChatAction("record_video_note").catch(() => {});
    }, 4000);

    const file = await ctx.api.getFile(src.file_id);
    if (!file.file_path) throw new Error("Telegram returned no file_path");

    const url = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download failed: ${res.status} ${res.statusText}`);
    await Bun.write(inPath, await res.arrayBuffer());

    await convertToRoundVideo(inPath, outPath);

    clearInterval(actionTimer);
    actionTimer = undefined;
    await ctx.replyWithChatAction("upload_video_note");

    await ctx.replyWithVideoNote(new InputFile(outPath), { length: ROUND_SIZE });
  } catch (err) {
    console.error("[convert] failed:", err);
    await ctx
      .reply("Sorry — couldn't convert that one. Make sure it's a normal video file under 20 MB.")
      .catch(() => {});
  } finally {
    if (actionTimer) clearInterval(actionTimer);
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

bot.on(["message:video", "message:video_note", "message:animation"], handleVideo);
bot.on("message:document", async (ctx, next) => {
  if (ctx.message.document.mime_type?.startsWith("video/")) {
    await handleVideo(ctx);
  } else {
    await next();
  }
});

// Fallback for any other message
bot.on("message", (ctx) => ctx.reply(WELCOME));

bot.catch((err) => {
  if (err.error instanceof GrammyError) {
    console.error("[grammy] api error:", err.error.description);
  } else if (err.error instanceof HttpError) {
    console.error("[grammy] network error:", err.error);
  } else {
    console.error("[grammy] unknown error:", err.error);
  }
});

const me = await bot.api.getMe();
console.log(`Bot @${me.username} started (id=${me.id})`);

await bot.start({
  drop_pending_updates: true,
  onStart: () => console.log("Long-polling for updates…"),
});
