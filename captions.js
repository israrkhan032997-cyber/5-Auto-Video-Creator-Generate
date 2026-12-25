// Break a timed subtitle cue into short readable pages.
export function cues(script, duration) {
  const words = script
    .trim()
    .replace(/[\x00-\x1f]/g, " ")
    .split(/\s+/u)
    .flatMap((w) => w.match(/.{1,22}/gu) || []);
  const pages = [];
  let lines = [],
    weight = 0;
  function flush() {
    if (lines.length) pages.push({ lines, weight });
    lines = [];
    weight = 0;
  }
  for (const word of words) {
    const last = lines.at(-1);
    if (last && [...last, ...word].length < 22)
      lines[lines.length - 1] += " " + word;
    else {
      if (lines.length === 2) flush();
      lines.push(word);
    }
    weight += Math.max(3, word.length) + (/[.,!?;:]$/.test(word) ? 3 : 1);
    if (/[.!?]$/.test(word)) flush();
  }
  flush();
  const total = pages.reduce((a, b) => a + b.weight, 0);
  let t = 0;
  return pages.map(({ weight, lines }) => ({
    start: (t / total) * duration,
    end: ((t += weight) / total) * duration,
    lines,
  }));
}

// Approximate script timing, snapping phrase boundaries to nearby quiet intervals.
export async function makeSrt(script, blob) {
  const samples = new Int16Array(await blob.arrayBuffer(), 44);
  const duration = samples.length / 24000;
  const blocks = cues(script, duration);
  let prev = 0;
  const stamp = (t) =>
    new Date(Math.round(t * 1000))
      .toISOString()
      .slice(11, 23)
      .replace(".", ",");
  return blocks
    .map(({ start, end, lines }, i) => {
      let boundary = end;
      if (i < blocks.length - 1) {
        const radius = Math.min(
          0.34,
          (end - start) * 0.28,
          (blocks[i + 1].end - end) * 0.28,
        );
        let best = Infinity;
        for (let d = -radius; d <= radius; d += 0.01) {
          const mid = Math.round((end + d) * 24000);
          let score = Math.abs(d) * 240;
          for (let j = mid - 720; j < mid + 720; j += 6)
            score += Math.abs(samples[j] || 0) / 240;
          if (score < best) {
            best = score;
            boundary = end + d;
          }
        }
      }
      const text =
        i +
        1 +
        "\n" +
        stamp(prev) +
        " --> " +
        stamp(boundary) +
        "\n" +
        lines.join("\n") +
        "\n";
      prev = boundary;
      return text;
    })
    .join("\n");
}
