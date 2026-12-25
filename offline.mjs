import { mkdir, rename, stat } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { dirname } from "node:path";
const jobs = [
  [
    "onnx-community/Kokoro-82M-v1.0-ONNX",
    [
      "config.json",
      "tokenizer.json",
      "tokenizer_config.json",
      "onnx/model_quantized.onnx",
      ...["af_heart", "af_bella", "am_adam", "am_michael"].map(
        (v) => "voices/" + v + ".bin",
      ),
    ],
  ],
];
for (const [model, files] of jobs) {
  for (const file of files) {
    const relative = model + "/resolve/main/" + file;
    const target = "models/" + relative;
    if ((await stat(target).catch(() => null))?.size > 0) continue;
    await mkdir(dirname(target), { recursive: true });
    console.log("Downloading", file);
    const r = await fetch("https://huggingface.co/" + relative);
    if (!r.ok) throw Error(file + " HTTP " + r.status);
    await pipeline(r.body, createWriteStream(target + ".part"));
    const size = (await stat(target + ".part")).size;
    if (!size || (file.endsWith(".onnx") && size < 80000000))
      throw Error("Incomplete download. Restart the installer.");
    await rename(target + ".part", target);
  }
}
console.log("Model downloads finished. Start the studio.");
