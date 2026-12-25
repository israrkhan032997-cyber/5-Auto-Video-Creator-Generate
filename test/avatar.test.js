import { test } from "node:test";
import assert from "node:assert/strict";
import { avatar } from "../lib/motion.js";
import { titles } from "../lib/finish.js";
import { randomUUID } from "node:crypto";
import { makeSrt } from "../captions.js";
const run = (b) => avatar({ site: 0, ...b }, null, (x) => x);
const request = randomUUID(),
  consent = true;
test("MoDA public contract, invalid references, SSE and quota handling", async (t) => {
  delete process.env.HF_TOKEN;
  let event =
    'event: complete\ndata: [{"video":{"path":"/tmp/gradio/aaa/video.mp4"}},"done"]\n\n';
  t.mock.method(globalThis, "fetch", async (url, opt) => {
    assert.equal(opt.headers.Authorization, undefined);
    assert.match(
      url,
      /^https:\/\/multimodalart-moda-fast-talking-head\.hf\.space\/gradio_api\//,
    );
    if (url.endsWith("/upload"))
      return Response.json(["/tmp/gradio/abc/" + opt.body.get("files").name]);
    if (url.endsWith("generate_motion")) {
      const d = JSON.parse(opt.body).data;
      assert.ok(d[1].path.endsWith("take.wav"));
      assert.ok(d[0].path.endsWith("portrait.jpg"));
      assert.deepEqual(d.slice(2), ["None", 1.2]);
      return Response.json({ event_id: "test12345" });
    }
    return new Response("event: heartbeat\ndata: null\n\n" + event);
  });
  const bytes = Buffer.alloc(25000);
  bytes.writeUInt16BE(0xffd8);
  const upload = (kind) =>
    run({
      action: "upload",
      request,
      kind,
      consent,
      bytes: bytes.toString("base64"),
    });
  const image = (await upload("image")).ref;
  bytes.write("RIFF");
  bytes.write("WAVE", 8);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(24000, 24);
  bytes.writeUInt16LE(16, 34);
  const audio = (await upload("audio")).ref;
  const body = {
    action: "create",
    request,
    image,
    audio,
    consent,
    resolution: "1080p",
    ratio: "9:16",
  };
  await assert.rejects(run({ ...body, consent: false }));
  const { job } = await run(body);
  const poll = () => run({ action: "poll", job });
  assert.equal((await poll()).state, "completed");
  await assert.rejects(run({ action: "poll", job: job + "x" }));
  event = 'event: error\ndata: "quota exhausted"\n\n';
  assert.match((await poll()).detail, /quota/);
  event =
    'event: complete\ndata: [{"video":{"path":"/tmp/gradio/../bad.mp4"}}]\n\n';
  assert.equal((await poll()).state, "failed");
});
test("Local SRT follows the full input duration", async () => {
  const srt = await makeSrt(
    "Hello, camera. Second sentence.",
    new Blob([new Uint8Array(96044)]),
  );
  assert.match(srt, /00:00:00,000 --> /);
  assert.match(srt, /00:00:02,000/);
});
test("caption cue times, geometry, sanitization", () => {
  const s = "1\n00:00:01,120 --> 00:00:04,560\nHello {\\pos(2,2)}camera";
  const a = titles(s, "9:16", "Lower");
  assert.match(a, /PlayResY: 1920/);
  assert.match(a, /0:00:01.12,0:00:04.56/);
  assert.doesNotMatch(a, /\\pos/);
  assert.match(titles(s, "16:9", "Top"), /PlayResX: 1920/);
});
