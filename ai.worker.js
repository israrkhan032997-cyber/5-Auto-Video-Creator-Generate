import wasmUrl from "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url";
import { env, RawAudio } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = {
  wasm: new URL(wasmUrl, location.href).href,
};
const network = self.fetch.bind(self);
self.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || String(input);
  if (
    location.origin === "http://127.0.0.1:4188" &&
    url.startsWith("https://huggingface.co/")
  ) {
    const r = await network("/models/" + url.slice(23), init);
    if (r.ok) return r;
  }
  return network(input, init);
};
env.backends.onnx.wasm.numThreads = 1;
const note = (message) => postMessage({ message });
function progress_callback(e) {
  if (e.status === "progress" && e.total > 1000000)
    note("Downloading " + e.file + " · " + Math.round(e.progress) + "%");
}
self.onmessage = async ({ data: p }) => {
  try {
    const tts = await KokoroTTS.from_pretrained(
      "onnx-community/Kokoro-82M-v1.0-ONNX",
      { dtype: "q8", device: "wasm", progress_callback },
    );
    const chunks = p.script.match(/[\s\S]{1,190}(?:\s|$)|[\s\S]{1,190}/g);
    const buffers = [];
    for (const chunk of chunks) {
      note("Speaking part " + (buffers.length + 1) + " of " + chunks.length);
      const clip = await tts.generate(chunk.trim(), {
        voice: p.voice,
        speed: p.tone === "Calm" ? 0.92 : p.tone === "Energetic" ? 1.08 : 1,
      });
      buffers.push(clip.audio);
    }
    const full = new Float32Array(buffers.reduce((n, b) => n + b.length, 0));
    let start = 0;
    for (const b of buffers) {
      full.set(b, start);
      start += b.length;
    }
    postMessage({ blob: new RawAudio(full, 24000).toBlob() });
  } catch (e) {
    console.error(e);
    postMessage({
      error:
        "Model could not run. Check the download and available memory, or use " +
        "an audio file.",
    });
  }
};
