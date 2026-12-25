import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { burn } from "./finish.js";
import { createHmac, randomBytes } from "node:crypto";
const sites = [
  ["multimodalart-moda-fast-talking-head", "generate_motion"],
  ["unitedk-my-sadtalker", "generate_video"],
  ["maxmind-sadtalker", "generate"],
];
const transient = randomBytes(32);
const fail = (message, publicStatus = 400) => {
  throw Object.assign(Error(message), { publicStatus });
};
const quota =
  "Free GPU quota or queue limit reached. Wait for reset or use your own free HF_TOKEN in Setup.";
function sign(data) {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  const mac = createHmac(
    "sha256",
    process.env.HF_TOKEN || process.env.MOTION_SECRET || transient,
  )
    .update(payload)
    .digest("base64url");
  return payload + "." + mac;
}
function check(ticket, kind) {
  if (typeof ticket !== "string" || ticket.length > 48000)
    fail("Missing render reference.");
  let data;
  try {
    data = JSON.parse(Buffer.from(ticket.split(".")[0], "base64url"));
  } catch {}
  if (!data || data.kind !== kind || sign(data) !== ticket)
    fail("Render reference expired. Start again with this draft.");
  return data;
}
async function remote(site, path, options = {}, timeout = 60000) {
  const headers = { ...options.headers };
  if (process.env.HF_TOKEN)
    headers.Authorization = "Bearer " + process.env.HF_TOKEN;
  let r;
  try {
    r = await fetch(
      "https://" + sites[site][0] + ".hf.space/gradio_api" + path,
      {
        ...options,
        redirect: "error",
        headers,
        signal: AbortSignal.timeout(timeout),
      },
    );
  } catch {
    fail(
      "Video could not be reached. Check the Space and your internet connection.",
      503,
    );
  }
  if (!r.ok)
    fail(
      r.status === 429
        ? quota
        : [401, 403].includes(r.status)
          ? "Hugging Face denied access. Check HF_TOKEN and free Space access."
          : r.status === 404
            ? "This Space job or file has expired. Start a new render."
            : "Video Space unavailable (" + r.status + "). Try later.",
      502,
    );
  return r;
}
async function result(site, id) {
  const response = await remote(
    site,
    "/call/" + sites[site][1] + "/" + id,
    {},
    246000,
  );
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const part of response.body) {
    buffer += decoder.decode(part, { stream: true });
    if (buffer.length > 2000000) fail("Invalid Space response.", 502);
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop();
    for (const event of events) {
      const type = event.match(/^event:\s*(\w+)/m)?.[1];
      if (!["complete", "error"].includes(type)) continue;
      const raw = event.match(/^data: *(.*)$/m)?.[1] || "null";
      if (/quota|rate.limit|gpu time limit/i.test(raw))
        return { state: "failed", detail: quota };
      if (type === "error")
        return {
          state: "failed",
          detail:
            "Video GPU request failed. Check free quota and Space availability, then try a shorter clip.",
        };
      const item = JSON.parse(raw)?.[0];
      const video = item?.video || item;
      const path = video?.path;
      if (!/^\/tmp\/gradio\/[\w-]+\/[\w. -]+\.mp4$/i.test(path))
        return {
          state: "failed",
          detail:
            "Video returned no usable MP4. Try a shorter voice take and a clear front-facing portrait.",
        };
      return { state: "completed", path };
    }
  }
  fail("Space stream disconnected. Try resuming the render.", 502);
}
export async function avatar(b, res, json) {
  if (process.env.VERCEL && !process.env.HF_TOKEN && !process.env.MOTION_SECRET)
    fail(
      "Set MOTION_SECRET in Vercel to a private random string, then redeploy.",
      503,
    );
  if (b.action === "upload" || b.action === "create") {
    if (
      !b.consent ||
      b.consent !== true ||
      !/^[-a-z0-9]{36}$/i.test(b.request || "")
    )
      fail("Confirm rights and upload permission.");
  }
  const site = b.site;
  if (
    ["upload", "create"].includes(b.action) &&
    (!Number.isInteger(site) || !sites[site])
  )
    fail("Choose a supported video provider.");
  if (b.action === "upload") {
    const pic = b.kind === "image";
    if (
      !["image", "audio"].includes(b.kind) ||
      typeof b.bytes !== "string" ||
      b.bytes.length > 4000000
    )
      fail("Invalid media size.");
    const buf = Buffer.from(b.bytes, "base64");
    if (
      buf.length < 128 ||
      (pic
        ? buf.readUInt16BE(0) !== 0xffd8
        : buf.toString("ascii", 0, 4) !== "RIFF" ||
          buf.toString("ascii", 8, 12) !== "WAVE" ||
          buf.readUInt32LE(24) !== 24000 ||
          buf.readUInt16LE(22) !== 1 ||
          buf.readUInt16LE(34) !== 16 ||
          buf.length > 2880044)
    )
      fail("Use the prepared JPEG and mono WAV.");
    const form = new FormData();
    form.append(
      "files",
      new Blob([buf], { type: pic ? "image/jpeg" : "audio/wav" }),
      pic ? "portrait.jpg" : "take.wav",
    );
    const [id] = await (
      await remote(site, "/upload", { method: "POST", body: form })
    ).json();
    if (typeof id !== "string" || !id.startsWith("/tmp/gradio/"))
      fail("Space upload failed.", 502);
    return json({ ref: sign({ site, kind: b.kind, id, request: b.request }) });
  }
  if (b.action === "create") {
    const image = check(b.image, "image"),
      audio = check(b.audio, "audio");
    if (
      image.site !== site ||
      audio.site !== site ||
      image.request !== b.request ||
      audio.request !== b.request ||
      !["9:16", "16:9", "1:1"].includes(b.ratio) ||
      !["720p", "1080p"].includes(b.resolution)
    )
      fail("Check media and dimensions.");
    const file = (x) => ({ path: x.id, meta: { _type: "gradio.FileData" } });

    const reply = await remote(site, "/call/" + sites[site][1], {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data:
          site === 0
            ? [file(image), file(audio), "None", 1.2]
            : [file(image), file(audio), "full", false, false, 2, 256, 0],
      }),
    });
    const { event_id: id } = await reply.json();
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(id || ""))
      fail("Invalid event reference.", 502);
    return json({
      id,
      job: sign({
        kind: "event",
        site,
        id,
        ratio: b.ratio,
        resolution: b.resolution,
      }),
    });
  }
  if (b.action === "poll") {
    const event = check(b.job, "event");
    const r = await result(event.site, event.id);
    if (r.state !== "completed") return json(r);
    return json({
      state: "completed",
      job: sign({ ...event, kind: "video", path: r.path }),
    });
  }
  const job = check(b.job, "video");
  if (!["clean", "styled", "raw"].includes(b.file)) fail("Invalid file type.");
  const styled = b.file === "styled";
  if (
    styled &&
    (!["Lower", "Top"].includes(b.place) ||
      typeof b.srt !== "string" ||
      b.srt.length > 30000 ||
      !b.srt)
  )
    fail("Missing captions.");
  const input = await remote(job.site, "/file=" + encodeURI(job.path));
  if (b.file === "raw") {
    res.setHeader("Content-Type", "video/mp4");
    return pipeline(Readable.fromWeb(input.body), res);
  }
  return burn(
    input,
    styled ? b.srt : "",
    job.ratio,
    b.place,
    res,
    job.resolution,
  );
}
