import { test } from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import handler from "../api/studio.js";
delete process.env.GEMINI_API_KEY;
delete process.env.HF_TOKEN;
delete process.env.VERCEL;
Object.assign(process.env, {
  GROQ_API_KEY: "example-groq",
  ELEVENLABS_API_KEY: "example-eleven",
});
async function call(body) {
  const data = [];
  const res = new Writable({
    write(chunk, enc, cb) {
      data.push(chunk);
      cb();
    },
  });
  res.setHeader = () => {};
  await handler(
    {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
      },
      body,
    },
    res,
  );
  const bytes = Buffer.concat(data);
  return {
    status: res.statusCode || 200,
    data: bytes[0] === 123 ? JSON.parse(bytes.toString()) : bytes,
  };
}
test("Configuration exposes only readiness. Unsupported actions and invalid parameters block calls.", async () => {
  assert.deepEqual((await call()).data, {
    groq: true,
    motion: true,
    gemini: false,
    hf: false,
    eleven: true,
  });
  for (const request of [
    { action: "render", consent: false },
    { action: "speech", voice: "Unknown" },
    { action: "script", topic: "" },
    { action: "invalid", job: "not-signed" },
  ])
    assert.equal((await call(request)).status, 400);
});
test("Groq chat and ElevenLabs MP3 preserve the accepted script", async (t) => {
  const script = "Move the router to an open shelf.";
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const b = JSON.parse(opts.body);
    if (url.includes("groq.com")) {
      assert.equal(b.model, "openai/gpt-oss-120b");
      assert.equal(b.messages[1].content, "Wi-Fi");
      return Response.json({ choices: [{ message: { content: script } }] });
    }
    assert.match(url, /api.elevenlabs.io/);
    assert.equal(b.text, script);
    assert.equal(b.model_id, "eleven_multilingual_v2");
    return new Response("voice");
  });
  const out = await call({
    action: "script",
    topic: "Wi-Fi",
    tone: "Friendly",
    seconds: 15,
  });
  assert.equal(out.data.script, script);
  const r = await call({
    action: "speech",
    script: out.data.script,
    voice: "Alice",
    tone: "Calm",
  });
  assert.equal(r.data.toString(), "voice");
});
test("Groq outage routes script to Gemini, using only server credentials", async (t) => {
  process.env.GEMINI_API_KEY = "test-google";
  t.after(() => {
    delete process.env.GEMINI_API_KEY;
  });
  t.mock.method(globalThis, "fetch", async (url, o) => {
    if (url.includes("groq.com")) return new Response("", { status: 429 });
    assert.equal(o.headers["x-goog-api-key"], "test-google");
    assert.equal(JSON.parse(o.body).contents[0].parts[0].text, "Camera");
    return Response.json({
      candidates: [{ content: { parts: [{ text: "Clean the lens." }] } }],
    });
  });
  const r = await call({
    action: "script",
    topic: "Camera",
    seconds: 15,
    tone: "Friendly",
  });
  assert.deepEqual(r.data, { engine: "Gemini", script: "Clean the lens." });
});
test("Gemini voice sends the selected voice and approved text", async (t) => {
  process.env.GEMINI_API_KEY = "test-google";
  t.after(() => {
    delete process.env.GEMINI_API_KEY;
  });
  t.mock.method(globalThis, "fetch", async (url, o) => {
    const d = JSON.parse(o.body);
    assert.equal(d.generation_config.speech_config[0].voice, "Puck");
    assert.equal(d.input[0].content[0].text, "Hello");
    return Response.json({
      steps: [
        {
          content: [
            { type: "audio", data: Buffer.from("RIFFtest").toString("base64") },
          ],
        },
      ],
    });
  });
  const r = await call({
    action: "speech",
    script: "Hello",
    tone: "Friendly",
    engine: "Gemini",
    voice: "Puck",
  });
  assert.equal(r.data.toString(), "RIFFtest");
});
test("Microsoft Edge streams the chosen voice without a key", async (t) => {
  const { MsEdgeTTS } = await import("msedge-tts");
  t.mock.method(MsEdgeTTS.prototype, "setMetadata", async (name) =>
    assert.equal(name, "en-US-GuyNeural"),
  );
  t.mock.method(MsEdgeTTS.prototype, "toStream", (text) => {
    assert.equal(text, "A &amp; B");
    return { audioStream: [Buffer.from("mp3")] };
  });
  const r = await call({
    action: "speech",
    script: "A & B",
    tone: "Calm",
    engine: "Microsoft Edge",
    voice: "Guy",
  });
  assert.equal(r.data.toString(), "mp3");
});
test("Burst requests are throttled", async () => {
  let code;
  for (let i = 0; i < 9; i++)
    code = (await call({ action: "script", topic: "" })).status;
  assert.equal(code, 429);
});
