export async function portrait(file) {
  if (
    !file ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12e6
  )
    throw Error("Choose a JPG, PNG or WebP up to 12 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = 2 * Math.floor((bitmap.width * scale) / 2);
  c.height = 2 * Math.floor((bitmap.height * scale) / 2);
  if (Math.min(c.width, c.height) < 384) {
    bitmap.close();
    throw Error("Use a larger portrait, at least 384 px on the short side.");
  }
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  const data = c.toDataURL("image/jpeg", 0.9);
  return data;
}
export function read64(blob) {
  return new Promise((resolve, reject) => {
    const f = new FileReader();
    f.onerror = reject;
    f.onload = () => resolve(f.result.split(",")[1]);
    f.readAsDataURL(blob);
  });
}
// Normalize captures and uploads before playback. The render receives this exact take.
export async function normalize(blob) {
  if (!blob?.size || blob.size > 20e6)
    throw Error("Choose an audio file up to 20 MB.");
  const ctx = new AudioContext();
  let audio;
  try {
    audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw Error("Audio could not be decoded. Try a WAV or MP3.");
  } finally {
    await ctx.close();
  }
  if (audio.duration > 60.01 || audio.duration < 0.4)
    throw Error(
      "Use a recording between 0.4 and 60 seconds. Shorten the script if needed.",
    );
  const n = Math.min(1440000, Math.round(audio.duration * 24000));
  const dest = new OfflineAudioContext(1, n, 24000),
    source = dest.createBufferSource();
  source.buffer = audio;
  source.connect(dest.destination);
  source.start();
  const samples = (await dest.startRendering()).getChannelData(0);
  const data = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (i, t) =>
    [...t].forEach((x, k) => data.setUint8(i + k, x.charCodeAt(0)));
  str(0, "RIFF");
  data.setUint32(4, 36 + n * 2, true);
  str(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, 24000, true);
  data.setUint32(28, 48000, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  str(36, "data");
  data.setUint32(40, n * 2, true);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
    data.setInt16(
      44 + i * 2,
      Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))),
      true,
    );
  }
  if (peak < 0.001)
    throw Error("This take sounds silent. Check the microphone or audio file.");
  return new Blob([data], { type: "audio/wav" });
}
export function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export async function frame(p, [w, h]) {
  const img = new Image();
  img.src = p.image;
  await img.decode();
  const scale = Math.max(w / img.width, h / img.height);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    img,
    ((w - img.width * scale) * p.x) / 100,
    ((h - img.height * scale) * p.y) / 100,
    img.width * scale,
    img.height * scale,
  );
  for (const q of [0.97, 0.93, 0.89, 0.85]) {
    const jpeg = c.toDataURL("image/jpeg", q).split(",")[1];
    if (jpeg.length < 3960000) return jpeg;
  }
  throw Error("Choose a less detailed photo or use 720p.");
}
