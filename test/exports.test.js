import test from "node:test";
import assert from "node:assert/strict";
import { cues } from "../captions.js";
import { options, eleven } from "../voices.js";
test("Readable cue groups preserve duration", () => {
  const c = cues("Camera tips. " + "Words ".repeat(29), 12);
  assert.equal(c.at(-1).end, 12);
  assert.ok(
    c.every((x) => x.lines.length <= 2 && x.lines.every((l) => l.length <= 22)),
  );
});
test("Four voices on each speech engine", () => {
  for (const choices of [options, eleven]) assert.equal(choices.length, 4);
});
import { banks, chain } from "../voices.js";
test("Four voice banks and no paid fallback from a local choice", () => {
  for (const bank of Object.values(banks)) assert.equal(bank.length, 4);
  assert.deepEqual(chain("ElevenLabs", { eleven: true, gemini: true }), [
    "ElevenLabs",
    "Gemini",
    "Microsoft Edge",
    "Kokoro",
  ]);
  assert.deepEqual(chain("ElevenLabs", {}), ["Microsoft Edge", "Kokoro"]);
  assert.deepEqual(chain("Kokoro", { eleven: true, gemini: true }), ["Kokoro"]);
});
