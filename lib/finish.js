import { mkdir, mkdtemp, writeFile, rm, copyFile } from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { cues } from "../captions.js";
const run = promisify(execFile);
function stamp(t) {
  return new Date(Math.round(t * 1000)).toISOString().slice(12, 22);
}
function seconds(v) {
  const [h, m, s] = v.replace(",", ".").split(":");
  return 3600 * Number(h) + 60 * Number(m) + Number(s);
}
export function titles(srt, ratio, place) {
  const [w, h] =
    ratio === "9:16"
      ? [1080, 1920]
      : ratio === "16:9"
        ? [1920, 1080]
        : [1080, 1080];
  const margin = Math.round(h * (place === "Top" ? 0.095 : 0.164));
  const lines = [];
  for (const block of srt.replace(/\r/g, "").split(/\n\s*\n/)) {
    const m = block.match(
      /(\d\d:\d\d:\d\d[,.]\d+)\s*-->\s*(\d\d:\d\d:\d\d[,.]\d+)[^\n]*\n([\s\S]+)/,
    );
    if (!m) continue;
    const a = seconds(m[1]),
      b = seconds(m[2]);
    if (b <= a) continue;
    const text = m[3]
      .replace(/<[^>]*>/g, "")
      .replace(/[{}\\]/g, "")
      .trim();
    if (!text) continue;
    for (const c of cues(text, b - a)) {
      const longest = Math.max(
        ...c.lines.map((x) =>
          [...x].reduce(
            (n, l) => n + (/[WM@%]|[^\x00-\x7F]/.test(l) ? 1.1 : 0.69),
            0,
          ),
        ),
      );
      const scale = Math.min(
        100,
        Math.floor(((w * 0.79) / (57 * longest)) * 100),
      );
      lines.push(
        "Dialogue: 0," +
          stamp(a + c.start) +
          "," +
          stamp(a + c.end) +
          ",Sub,,0,0,0,,{\\fscx" +
          scale +
          "}" +
          c.lines.join("\\N"),
      );
    }
  }
  if (!lines.length) throw Error("No timed captions");
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
ScaledBorderAndShadow: yes
WrapStyle: 2
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Sub,DejaVu Sans,57,&H00FFFFFF,&H00FFFFFF,&H38161110,&H38161110,-1,0,0,0,100,100,0,0,3,10,0,${place === "Top" ? 8 : 2},70,70,${margin},1
[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
${lines.join("\n")}\n`;
}
export async function burn(input, srt, ratio, place, res, resolution) {
  const dir = await mkdtemp(join(tmpdir(), "presenter-"));
  try {
    const size = resolution === "720p" ? 720 : 1080;
    const w = ratio === "16:9" ? (size * 16) / 9 : size,
      h = ratio === "9:16" ? (size * 16) / 9 : size;
    const filter =
      "scale=" +
      w +
      ":" +
      h +
      ":force_original_aspect_ratio=increase:flags=lanczos,crop=" +
      w +
      ":" +
      h +
      ",setsar=1";
    if (srt) {
      await writeFile(join(dir, "sub.ass"), titles(srt, ratio, place));
      await mkdir(join(dir, "type"));
      await copyFile(
        join(process.cwd(), "fonts/DejaVuSans-Bold.ttf"),
        join(dir, "type/font.ttf"),
      );
    }
    await pipeline(
      Readable.fromWeb(input.body),
      createWriteStream(join(dir, "in.mp4")),
    );
    const bin = process.env.VERCEL
      ? join(process.cwd(), "node_modules/@ffmpeg-installer/linux-x64/ffmpeg")
      : "ffmpeg";
    // Preserve native frames and skip encoding when the cloud file already fits.
    if (!srt) {
      const info = await run(
        bin,
        ["-nostdin", "-protocol_whitelist", "file,pipe", "-i", "in.mp4"],
        { cwd: dir, timeout: 9000, windowsHide: true },
      ).catch((e) => e);
      const dimensions = info.stderr?.match(
        /Video: h264[^\n]*?\b(\d+)x(\d+)\b/,
      );
      if (
        dimensions &&
        Number(dimensions[1]) === w &&
        Number(dimensions[2]) === h &&
        /Audio: aac/.test(info.stderr)
      ) {
        res.setHeader("Content-Type", "video/mp4");
        await pipeline(createReadStream(join(dir, "in.mp4")), res);
        return;
      }
    }
    await run(
      bin,
      [
        "-nostdin",
        "-filter_threads",
        "2",
        "-threads",
        "2",
        "-loglevel",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-i",
        "in.mp4",
        "-vf",
        filter + (srt ? ",ass=sub.ass:fontsdir=type" : ""),
        "-map",
        "0:v:0",
        "-map",
        "0:a:0",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-threads",
        "3",
        "-crf",
        "19",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "copy",
        "-movflags",
        "+faststart",
        "out.mp4",
      ],
      { cwd: dir, timeout: 180000, killSignal: "SIGKILL", windowsHide: true },
    );
    res.setHeader("Content-Type", "video/mp4");
    await pipeline(createReadStream(join(dir, "out.mp4")), res);
  } catch (e) {
    throw Object.assign(
      Error(
        "MP4 finishing failed. Check FFmpeg with libx264 and libass, or use the raw Space download.",
      ),
      { publicStatus: 502 },
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
