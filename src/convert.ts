export const ROUND_SIZE = 384;
export const MAX_DURATION_SEC = 60;

export async function convertToRoundVideo(input: string, output: string): Promise<void> {
  const filter = `crop=min(iw\\,ih):min(iw\\,ih),scale=${ROUND_SIZE}:${ROUND_SIZE},setsar=1`;

  const proc = Bun.spawn(
    [
      "ffmpeg",
      "-hide_banner",
      "-loglevel", "error",
      "-y",
      "-i", input,
      "-t", String(MAX_DURATION_SEC),
      "-vf", filter,
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "28",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "96k",
      "-ar", "44100",
      "-movflags", "+faststart",
      output,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );

  const [stderr, exitCode] = await Promise.all([
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  if (exitCode !== 0) {
    throw new Error(`ffmpeg exited ${exitCode}: ${stderr.trim() || "(no stderr)"}`);
  }
}
