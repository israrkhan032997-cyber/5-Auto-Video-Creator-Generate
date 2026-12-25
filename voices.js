export const options = [
  ["Heart", "Female · Warm", "af_heart"],
  ["Bella", "Female · Clear", "af_bella"],
  ["Adam", "Male · Deep", "am_adam"],
  ["Michael", "Male · Relaxed", "am_michael"],
];
export const eleven = [
  ["Alice", "Female · Clear"],
  ["Sarah", "Female · Reassuring"],
  ["Roger", "Male · Casual"],
  ["George", "Male · Warm"],
];
export const banks = {
  ElevenLabs: eleven,
  Gemini: [
    ["Kore", "Female · Firm"],
    ["Aoede", "Female · Breezy"],
    ["Puck", "Male · Upbeat"],
    ["Charon", "Male · Informative"],
  ],
  "Microsoft Edge": [
    ["Jenny", "Female · Friendly"],
    ["Aria", "Female · Clear"],
    ["Guy", "Male · Conversational"],
    ["Christopher", "Male · Deep"],
  ],
  Kokoro: options,
};
export function chain(first, config) {
  const order = Object.keys(banks);
  return order
    .slice(order.indexOf(first))
    .filter((x) =>
      x === "ElevenLabs"
        ? config.eleven
        : x === "Gemini"
          ? config.gemini
          : true,
    );
}
