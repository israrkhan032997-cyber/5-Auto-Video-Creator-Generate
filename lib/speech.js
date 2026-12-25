import { banks } from "../voices.js";
const issue = (s, status = 502) => {
  throw Object.assign(Error(s), { publicStatus: status });
};
async function google(path, body) {
  if (!process.env.GEMINI_API_KEY)
    issue("Add GEMINI_API_KEY to use Gemini.", 503);
  const r = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/" + path,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(48000),
    },
  );
  if (!r.ok)
    issue(
      "Gemini request failed (" +
        r.status +
        "). Check model access, key and quota.",
    );
  return r.json();
}
export async function geminiScript(messages) {
  const model = process.env.GEMINI_SCRIPT_MODEL || "gemini-flash-latest";
  const data = await google(
    "models/" + encodeURIComponent(model) + ":generateContent",
    {
      systemInstruction: { parts: [{ text: messages[0].content }] },
      contents: [{ role: "user", parts: [{ text: messages[1].content }] }],
      generationConfig: { temperature: 0.72 },
    },
  );
  const c = data.candidates?.[0];
  const text = c?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text || "")
    .join("")
    .trim();
  if (!text || text.length > 1000 || c.finishReason === "MAX_TOKENS")
    issue("Gemini returned no complete draft. Try a shorter topic.");
  return text;
}
export async function speech(engine, voice, script, tone, res) {
  if (
    !["Gemini", "Microsoft Edge"].includes(engine) ||
    !banks[engine].some((x) => x[0] === voice)
  )
    issue("Choose a valid voice.", 400);
  let audio,
    type = "audio/mpeg";
  if (engine === "Gemini") {
    const result = await google("interactions", {
      model: process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts",
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text: script,
              annotations: [
                {
                  type: "speech_metadata",
                  style: tone + " conversational delivery, natural pauses",
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice }] },
    });
    const parts = [
      result.output_audio,
      ...[...(result.steps || []), ...(result.outputs || [])].flatMap((x) => [
        x,
        ...(Array.isArray(x.content) ? x.content : [x.content]),
      ]),
    ];
    const data = parts.find(
      (p) => p?.data && (!p.type || p.type.includes("audio")),
    )?.data;
    if (!data) issue("No audio returned by Gemini.");
    audio = Buffer.from(data, "base64");
    type =
      audio.toString("ascii", 0, 4) === "RIFF"
        ? "audio/wav"
        : "application/octet-stream";
  } else {
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
    const tts = new MsEdgeTTS();
    let timer;
    try {
      audio = await Promise.race([
        (async () => {
          await tts.setMetadata(
            "en-US-" + voice + "Neural",
            OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3,
          );
          const safe = script
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;");
          const { audioStream } = tts.toStream(safe, {
            rate:
              tone === "Calm" ? "-7%" : tone === "Energetic" ? "+6%" : "+0%",
          });
          const chunks = [];
          for await (const chunk of audioStream)
            chunks.push(Buffer.from(chunk));
          return Buffer.concat(chunks);
        })(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error("Edge timeout")), 18000);
        }),
      ]);
    } catch {
      issue("Microsoft Edge voice unavailable. Try Kokoro.");
    } finally {
      clearTimeout(timer);
      try {
        tts.close();
      } catch {}
    }
  }
  if (!audio.length || audio.length > 4100000)
    issue("Audio unavailable or too long. Shorten your script.");
  res.setHeader("Content-Type", type);
  return res.end(audio);
}
