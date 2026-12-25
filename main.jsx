import { cues, makeSrt } from "./captions.js";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { get, set } from "idb-keyval";
import {
  Plus,
  Check,
  Mic,
  Upload,
  ArrowRight,
  ArrowLeft,
  AudioLines,
  Play,
  Pause,
  Settings2,
  Download,
  RotateCw,
  X,
  Clapperboard,
  Square,
  Camera,
  LoaderCircle,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  FileText,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { options, banks, chain } from "./voices.js";
import { normalize, portrait, frame, save, read64 } from "./media.js";
import examples from "./examples.json";
const steps = ["Topic", "Script", "Voice", "Portrait", "Export"];
const headings = [
  "What’s your topic?",
  "Polish your script",
  "Choose your voice",
  "Direct your presenter",
  "Review your video",
];
const empty = {
  step: 0,
  topic: "",
  script: "",
  tone: "Friendly",
  seconds: 15,
  voice: "Heart",
  provider: "Kokoro",
  motion: "MoDA Fast",
  ratio: "9:16",
  resolution: "1080p",
  x: 50,
  y: 35,
  request: null,
  job: null,
  ready: false,
  image: null,
  blob: null,
  movie: null,
  source: null,
  consent: false,
  placement: "Lower",
  index: 0,
};

const key = "framewell-cloud-v2";
function urlFor(blob) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
async function response(r) {
  if (!r.ok) {
    let msg;
    try {
      msg = (await r.json()).error;
    } catch {}
    throw Error(
      msg ||
        "Request failed (" + r.status + "). Check the server and try again.",
    );
  }
  return r.headers.get("content-type")?.includes("json") ? r.json() : r.blob();
}
function Select({ name, items, value, onChange }) {
  return (
    <label>
      {name}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Preview({ p, movie, track, edit, disabled }) {
  const shot = p.image || "/" + p.index + ".jpg";
  const ratio = p.ratio.replace(":", " / ");
  const line = cues(p.script || "Preview your presentation", 1)[0]?.lines.join(
    "\n",
  );
  return (
    <article>
      <div className="row previewHead">
        <b>
          <Clapperboard />
          {movie ? "Final cut" : "Frame preview"}
        </b>
        <small>
          {p.ratio} · {p.resolution}
        </small>
      </div>
      <div
        className="stage"
        style={{
          aspectRatio: ratio,
          width: p.ratio === "9:16" ? "min(100%,270px)" : "100%",
        }}
      >
        {movie ? (
          <video controls playsInline src={movie} />
        ) : (
          <>
            <img
              alt="Presenter preview"
              src={shot}
              style={{ objectPosition: p.x + "% " + p.y + "%" }}
            />
            {p.placement !== "Off" && p.script && (
              <span
                className={
                  "sub " + (p.ratio === "16:9" ? "wide " : "") + p.placement
                }
              >
                {line}
              </span>
            )}
          </>
        )}
      </div>
      {!movie && (
        <>
          <div className="note">
            {p.image
              ? "Framing preview · motion after rendering"
              : "Sample portrait · choose a presenter"}
          </div>
          {!p.image && (
            <div className="faces">
              {[0, 1, 2].map((k) => (
                <button
                  aria-label={"Preview presenter " + (k + 1)}
                  disabled={disabled || !!p.job}
                  key={k}
                  onClick={() => edit({ index: k })}
                  aria-pressed={k === p.index}
                >
                  <img alt="" src={"/" + k + ".jpg"} />
                </button>
              ))}
            </div>
          )}
          {track && p.step !== 2 && <audio controls src={track} />}
        </>
      )}
      <div className="meter">
        <span>{p.actualModel || p.motion}</span>
        <span>
          {p.blob
            ? ((p.blob.size - 44) / 48000).toFixed(1) + "s"
            : p.seconds + "s target"}
        </span>
      </div>
    </article>
  );
}
function App() {
  const [p, update] = useState(null),
    [config, configure] = useState({}),
    [busy, status] = useState(""),
    [error, err] = useState(""),
    [modal, show] = useState(false),
    [mic, record] = useState(false),
    [elapsed, time] = useState(0),
    [stored, storage] = useState(true);
  const cancel = useRef(),
    rec = useRef(),
    timer = useRef(),
    mutex = useRef(false);
  const track = urlFor(p?.blob),
    movie = urlFor(p?.movie);
  useEffect(() => {
    Promise.all([
      get(key).catch(() => storage(false)),
      fetch("/api/studio")
        .then(response)
        .catch(() => ({})),
    ]).then(([draft, c]) => {
      configure(c);
      const first = c.eleven
        ? "ElevenLabs"
        : c.gemini
          ? "Gemini"
          : "Microsoft Edge";
      update(draft || { ...empty, provider: first, voice: banks[first][0][0] });
    });
  }, []);
  useEffect(() => {
    if (p) set(key, p).catch(() => storage(false));
  }, [p]);
  if (!p) return <main>Opening Framewell…</main>;
  const { step: s, provider, topic, tone, seconds, script, voice } = p;
  const length = p.blob ? (p.blob.size - 44) / 48000 : 0;
  const short = p.resolution === "1080p" ? 1080 : 720;
  const dim =
    p.ratio === "9:16"
      ? [short, (short * 16) / 9]
      : p.ratio === "16:9"
        ? [(short * 16) / 9, short]
        : [short, short];
  const low = p.source && (p.source[0] < dim[0] || p.source[1] < dim[1]);
  const block = !!busy || mic;

  const release = () => {
    cancel.current = null;
    mutex.current = false;
    status("");
  };
  function edit(data) {
    err("");
    update((old) => ({ ...old, ...data }));
  }
  function changeVoice(data) {
    edit({ ...data, voiceNote: "", blob: null, movie: null, consent: false });
  }
  function reset() {
    if (
      (s || topic || p.job) &&
      !confirm(
        "Clear the current draft and export? Active renders may continue.",
      )
    )
      return;
    const first = config.eleven
      ? "ElevenLabs"
      : config.gemini
        ? "Gemini"
        : "Microsoft Edge";
    update({ ...empty, provider: first, voice: banks[first][0][0] });
    err("");
  }
  const api = (body) =>
    fetch("/api/studio", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }).then(response);
  async function task(label, fn) {
    if (mutex.current) return;
    mutex.current = true;
    err("");
    status(label);
    document.querySelectorAll("audio,video").forEach((x) => x.pause());
    try {
      await fn();
    } catch (e) {
      err(e.message || "Unable to finish this step.");
    } finally {
      release();
    }
  }
  function access(feature) {
    if (!config[feature])
      throw Error(
        "Service not connected. See Setup for the required variable.",
      );
  }
  function draft() {
    task(
      config.groq ? "Writing with Groq · Gemini backup" : "Writing with Gemini",
      async () => {
        if (!config.groq && !config.gemini)
          throw Error(
            "Add GROQ_API_KEY or GEMINI_API_KEY in Setup, or write your own script.",
          );
        const data = await api({ action: "script", topic, tone, seconds });
        changeVoice({ step: 1, script: data.script, writer: data.engine });
      },
    );
  }
  function kokoro(selected) {
    const worker = new Worker(new URL("./ai.worker.js", import.meta.url), {
      type: "module",
    });
    return new Promise((resolve, reject) => {
      cancel.current = () => {
        worker.terminate();
        reject(Error("Stopped voice generation."));
      };
      worker.onerror = () => {
        worker.terminate();
        reject(
          Error(
            "Voice model failed to load. Check the network and available memory.",
          ),
        );
      };
      worker.onmessage = ({ data }) => {
        if (data.message) {
          status(data.message);
          return;
        }
        worker.terminate();
        data.error ? reject(Error(data.error)) : resolve(data.blob);
      };
      worker.postMessage({
        tone,
        script,
        voice: options.find((v) => v[0] === selected)[2],
      });
    });
  }
  function speak() {
    task("Preparing " + voice, async () => {
      const index = Math.max(
        0,
        banks[provider].findIndex((x) => x[0] === voice),
      );
      const errors = [];
      for (const engine of chain(provider, config)) {
        const chosen = banks[engine][index][0];
        status(
          (engine === provider ? "Preparing " : "Backup · ") +
            engine +
            " · " +
            chosen,
        );
        try {
          const result =
            engine === "Kokoro"
              ? await kokoro(chosen)
              : await api({
                  action: "speech",
                  engine,
                  script,
                  voice: chosen,
                  tone,
                });
          const blob = await normalize(result);
          edit({
            blob,
            provider: engine,
            voice: chosen,
            consent: false,
            voiceNote:
              engine === provider
                ? ""
                : provider +
                  " unavailable. Using " +
                  engine +
                  " · " +
                  chosen +
                  ".",
          });
          return;
        } catch (e) {
          if (/Stopped|shorten|60 seconds/i.test(e.message)) throw e;
          errors.push(engine + ": " + e.message);
        }
      }
      throw Error(errors.join(" · ") + " You can also record your own voice.");
    });
  }
  async function startMic() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return err("Recording needs HTTPS or localhost and a supported browser.");
    await task("Opening microphone", async () => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      try {
        const chunks = [],
          m = new MediaRecorder(stream);
        rec.current = m;
        m.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        m.onstop = () => {
          clearInterval(timer.current);
          stream.getTracks().forEach((t) => t.stop());
          record(false);
          task("Preparing recording", async () =>
            edit({
              blob: await normalize(new Blob(chunks, { type: m.mimeType })),
              voice: "Microphone",
              consent: false,
            }),
          );
        };
        m.start();
        time(0);
        record(true);
        const start = Date.now();
        timer.current = setInterval(() => {
          const t = (Date.now() - start) / 1000;
          time(Math.floor(t));
          if (t >= 59 && m.state === "recording") m.stop();
        }, 200);
      } catch (e) {
        stream.getTracks().forEach((t) => t.stop());
        throw e;
      }
    });
  }
  async function selectImage(f) {
    const image = await portrait(f);
    const img = new Image();
    img.src = image;
    await img.decode();
    edit({
      image,
      source: [img.width, img.height],
      x: 50,
      y: 35,
      consent: false,
      request: null,
    });
  }
  function exportFile(file) {
    task("Preparing " + file + " export", async () => {
      if (file === "srt")
        return save(new Blob([p.srt], { type: "text/plain" }), "captions.srt");
      const data = await api({
        action: "file",
        srt: file === "styled" ? p.srt : undefined,
        job: p.job,
        file,
        place: p.placement,
      });
      if (!data.size) throw Error("Empty file. Try refreshing the render.");
      if (file === "styled" || file === "clean")
        edit({ movie: data, cut: file });
      save(
        data,
        file === "srt"
          ? "captions.srt"
          : file === "clean" || file === "raw"
            ? "presenter.mp4"
            : "presenter-captioned.mp4",
      );
    });
  }
  function render() {
    task("Checking project", async () => {
      access("motion");
      let job = p.job;
      if (!p.ready) {
        if (!p.consent || !p.image || !p.blob)
          throw Error("Approve the portrait and recording first.");
        if (
          !job &&
          !confirm(
            "Send your photo and " +
              length.toFixed(1) +
              "s of speech to " +
              (p.motion === "MoDA Fast"
                ? "MoDA Fast and, on failure, SadTalker"
                : "SadTalker") +
              " on public Hugging Face Spaces? Hosts may retain files. Shared GPU limits apply.",
          )
        )
          return;
        const first = job ? p.site : p.motion === "MoDA Fast" ? 0 : 1;
        let media;
        const errors = [];
        for (let site = first; site < 3; site++) {
          const actualModel = site === 0 ? "MoDA Fast" : "SadTalker";
          const label =
            actualModel +
            (site === 2
              ? " · alternate host"
              : site === 1 && p.motion === "MoDA Fast"
                ? " · backup"
                : "");
          try {
            if (!job) {
              const request = crypto.randomUUID();
              edit({
                request,
                site,
                actualModel,
                id: null,
                job: null,
                ready: false,
              });
              status(label + " · uploading portrait and voice");
              media ??= await Promise.all([frame(p, dim), read64(p.blob)]);
              const send = async (kind, bytes) =>
                (
                  await api({
                    action: "upload",
                    kind,
                    bytes,
                    site,
                    request,
                    consent: true,
                  })
                ).ref;
              const [image, audio] = await Promise.all([
                send("image", media[0]),
                send("audio", media[1]),
              ]);
              status(label + " · submitting");
              const r = await api({
                action: "create",
                site,
                image,
                audio,
                request,
                consent: true,
                ratio: p.ratio,
                resolution: p.resolution,
              });
              job = r.job;
              edit({ job, id: r.id });
            }
            const ctrl = new AbortController();
            cancel.current = () => ctrl.abort();
            status(label + " · waiting for GPU and animation");
            const state = await fetch("/api/studio", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "poll", job }),
              signal: ctrl.signal,
            })
              .then(response)
              .catch((e) => {
                if (ctrl.signal.aborted) return null;
                throw e;
              });
            cancel.current = null;
            if (!state) return;
            if (state.state !== "completed")
              throw Error(state.detail || "No usable result.");
            job = state.job;
            edit({ job, actualModel, ready: true });
            break;
          } catch (e) {
            cancel.current = null;
            errors.push(label + " · " + e.message);
            if (
              /denied access|expired reference|Minute limit|Failed to fetch|NetworkError|Check media|portrait and approved|invalid media/i.test(
                e.message,
              )
            )
              throw e;
            job = null;
            edit({
              job: null,
              request: null,
              id: null,
              actualModel: null,
              ready: false,
            });
            if (
              site === 2 ||
              (site === 1 && /quota or queue limit/i.test(e.message))
            )
              throw Error(errors.join(" / "));
          }
        }
      }
      status("Preparing " + p.resolution + " MP4");
      const movie = await api({ action: "file", job, file: "clean" });
      if (!movie.size) throw Error("Empty video. Please retry.");
      const srt = await makeSrt(script, p.blob);
      edit({ movie, step: 4, cut: "clean", srt, subtitle: !!srt });
    });
  }
  const primary = (label, action, disabled = false) => (
    <button className="primary" disabled={disabled} onClick={action}>
      {label}
      <ArrowRight />
    </button>
  );
  const audioPlayer = p.blob && (
    <div className="take">
      <div className="row">
        <b>
          <AudioLines />
          {voice} · {((p.blob.size - 44) / 48000).toFixed(1)}s
        </b>
        <button className="link" onClick={() => save(p.blob, "voice.wav")}>
          <Download />
          WAV
        </button>
      </div>
      <audio
        controls
        src={track}
        onPlay={(e) =>
          document.querySelectorAll("audio,video").forEach((el) => {
            if (el !== e.target) el.pause();
          })
        }
      />
    </div>
  );
  const stages = [
    "Choose a subject and a delivery style.",
    "Check the facts and read the text aloud before you approve.",
    "Listen to the final take before moving on.",
    "Choose one clear, front-facing portrait. Keep the face and shoulders inside the frame.",
    "Watch the original first. Choose a captioned export below to preview and save that version.",
  ];
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <span>
              <AudioLines />
            </span>
            Framewell
          </div>
          <small className="tag">Presenter Studio</small>
          <div className="grow" />
          <button className="link" onClick={() => show(true)}>
            <Settings2 />
            Setup
          </button>
          <button className="new" disabled={block} onClick={reset}>
            <Plus />
            New video
          </button>
        </div>
      </header>
      <main>
        <div className="title row">
          <h1>Presenter studio</h1>
          <small className="draft">
            <i />
            {stored ? "Local draft" : "Storage unavailable"}
          </small>
        </div>
        <nav>
          {steps.map((v, i) => (
            <React.Fragment key={v}>
              {i > 0 && <hr />}
              <span className={s === i ? "active" : s > i ? "done" : ""}>
                <b>{i < s ? <Check /> : i + 1}</b>
                <em>{v}</em>
              </span>
            </React.Fragment>
          ))}
        </nav>
        <div className="layout">
          <section>
            <div className="eyebrow">
              STEP 0{s + 1} <span>/ 05</span>
            </div>
            <h2>{headings[s]}</h2>
            <p>{stages[s]}</p>
            {error && <div role="alert">{error}</div>}
            {busy && (
              <aside role="status">
                <LoaderCircle className="spin" />
                {busy}…
                {cancel.current && (
                  <button onClick={() => cancel.current?.()}>
                    {p.job ? "Pause checks" : "Stop"}
                  </button>
                )}
              </aside>
            )}
            {mic && (
              <button
                className="stop"
                onClick={() => {
                  if (rec.current.state === "recording") rec.current.stop();
                }}
              >
                <Square fill="currentColor" />
                Stop recording · {elapsed}s
              </button>
            )}
            <fieldset disabled={block}>
              {s === 0 && (
                <>
                  <label>
                    Video topic
                    <textarea
                      placeholder="e.g. Why your phone camera struggles in low light"
                      maxLength={300}
                      value={topic}
                      onChange={(e) => edit({ topic: e.target.value })}
                    />
                  </label>
                  <small className="counter">{topic.length} / 300</small>
                  <div className="chips">
                    {examples.map(([x], k) => (
                      <button
                        key={x}
                        className={topic === x ? "selected" : ""}
                        onClick={() => edit({ topic: x })}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                  <div className="row controls">
                    <Select
                      name="Delivery"
                      items={["Friendly", "Calm", "Energetic"]}
                      value={tone}
                      onChange={(tone) => edit({ tone })}
                    />
                    <Select
                      name="Target length"
                      items={[10, 15, 20, 30, 45, 60].map(
                        (x) => x + " seconds",
                      )}
                      value={seconds + " seconds"}
                      onChange={(x) => edit({ seconds: parseInt(x) })}
                    />
                  </div>
                  <div className="hint">
                    <Sparkles />
                    Groq · Gemini backup{" "}
                    <button className="link" onClick={() => show(true)}>
                      {config.groq || config.gemini
                        ? "Connected"
                        : "Configure AI"}
                      <ChevronRight />
                    </button>
                  </div>
                  {primary("Generate script", draft, !topic.trim())}
                  <button
                    className="manual link"
                    onClick={() =>
                      changeVoice({
                        step: 1,
                        script: "",
                        topic: topic || "My script",
                      })
                    }
                  >
                    <FileText />
                    Write my own script
                  </button>
                </>
              )}
              {s === 1 && (
                <>
                  <label>
                    {topic} {p.writer && <small>· {p.writer}</small>}
                    <textarea
                      className="long"
                      placeholder="Type or paste your script…"
                      value={script}
                      maxLength={1000}
                      onChange={(e) => changeVoice({ script: e.target.value })}
                    />
                  </label>
                  <div className="row">
                    <small>
                      {script.trim() ? script.trim().split(/\s+/).length : 0}{" "}
                      words · {script.length}/1000
                    </small>
                    <button className="link" onClick={draft}>
                      <RotateCw />
                      Rewrite
                    </button>
                  </div>
                  <button
                    className="link"
                    disabled={!script.trim()}
                    onClick={() =>
                      save(
                        new Blob([script], { type: "text/plain" }),
                        "script.txt",
                      )
                    }
                  >
                    <Download />
                    Save draft
                  </button>
                  {primary(
                    "Approve script",
                    () => edit({ step: 2 }),
                    !script.trim() || script.length > 1000,
                  )}
                </>
              )}
              {s === 2 && (
                <>
                  <blockquote>{script}</blockquote>
                  <div className="tabs">
                    {[...Object.keys(banks), "My voice"].map((name) => (
                      <button
                        key={name}
                        className={provider === name ? "chosen" : ""}
                        onClick={() =>
                          provider !== name &&
                          changeVoice({
                            provider: name,
                            voice: banks[name]?.[0][0] || "Microphone",
                          })
                        }
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  {provider === "My voice" ? (
                    <>
                      <div className="row controls">
                        <button onClick={startMic}>
                          <Mic />
                          Record voice
                        </button>
                        <label className="upload">
                          <Upload />
                          Upload audio
                          <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => {
                              const file = e.target.files[0];
                              e.target.value = "";
                              if (file)
                                task("Reading audio", async () =>
                                  edit({
                                    voice: "Uploaded audio",
                                    blob: await normalize(file),
                                    consent: false,
                                  }),
                                );
                            }}
                          />
                        </label>
                      </div>
                      <small>
                        Record up to 59 seconds or upload up to 20 MB. Use
                        headphones for a cleaner take.
                      </small>
                    </>
                  ) : (
                    <>
                      <div className="grid">
                        {banks[provider].map(([name, desc]) => (
                          <button
                            className={name === voice ? "selected" : ""}
                            key={name}
                            onClick={() =>
                              voice !== name && changeVoice({ voice: name })
                            }
                          >
                            <b>
                              {name}
                              {name === voice && <Check />}
                            </b>
                            <small>{desc}</small>
                          </button>
                        ))}
                      </div>
                      <small>
                        {provider === "Kokoro"
                          ? "English · on-device speech. First use downloads about 95 MB."
                          : (provider === "ElevenLabs" && config.eleven
                              ? "ElevenLabs uses credits. "
                              : "") +
                            "Your script goes to the first available service in order: " +
                            chain(provider, config).join(" → ") +
                            ". Kokoro runs locally."}
                      </small>
                      {p.blob ? (
                        <button className="link" onClick={speak}>
                          <RotateCw />
                          Try another take
                        </button>
                      ) : (
                        primary("Generate voice", speak)
                      )}
                    </>
                  )}
                  {p.voiceNote && <aside>{p.voiceNote}</aside>}
                  {audioPlayer}
                  {p.blob &&
                    primary("Approve voice", () =>
                      edit({ step: 3, consent: false }),
                    )}
                </>
              )}
              {s === 3 && (
                <>
                  {p.job || p.request ? (
                    <>
                      <aside>
                        {p.job
                          ? "Render submitted. Check status without creating a second video."
                          : "Submission incomplete. Retrying sends your files again and may use more free quota."}
                      </aside>
                      {p.id && <small>Video ID · {p.id}</small>}
                      {p.ready && (
                        <button onClick={() => exportFile("raw")}>
                          Save raw MP4
                        </button>
                      )}
                      {primary(
                        p.job ? "Resume render" : "Retry upload",
                        render,
                      )}
                      <button
                        className="link manual"
                        onClick={() => {
                          if (
                            confirm(
                              "Forget this reference? Your render may still finish on the shared GPU.",
                            )
                          )
                            edit({
                              job: null,
                              actualModel: null,
                              ready: false,
                              request: null,
                              consent: false,
                              id: null,
                            });
                        }}
                      >
                        Forget request
                      </button>
                    </>
                  ) : (
                    <>
                      <label className="upload photo">
                        <Camera />
                        {p.image ? "Replace portrait" : "Upload portrait"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => {
                            const f = e.target.files[0];
                            e.target.value = "";
                            if (f)
                              task("Checking portrait", () => selectImage(f));
                          }}
                        />
                      </label>
                      {!p.image && (
                        <button
                          className="manual link"
                          onClick={() =>
                            task("Preparing sample", async () =>
                              selectImage(
                                await (
                                  await fetch("/" + p.index + ".jpg")
                                ).blob(),
                              ),
                            )
                          }
                        >
                          Use selected sample portrait
                        </button>
                      )}
                      <div className="row controls">
                        <Select
                          name="Frame"
                          value={p.ratio}
                          items={["9:16", "16:9", "1:1"]}
                          onChange={(ratio) => edit({ ratio, consent: false })}
                        />
                        <Select
                          name="Quality"
                          value={p.resolution}
                          items={["1080p", "720p"]}
                          onChange={(resolution) =>
                            edit({ resolution, consent: false })
                          }
                        />
                      </div>
                      <small>
                        {dim.join(" × ")} px ·{" "}
                        {p.ratio === "9:16"
                          ? "Reels & Shorts"
                          : p.ratio === "16:9"
                            ? "Wide screen"
                            : "Square feed"}{" "}
                        · no blurred borders
                      </small>
                      {p.image && (
                        <>
                          <div className="row controls">
                            {["x", "y"].map((k) => (
                              <label key={k}>
                                {k === "x" ? "Horizontal" : "Vertical"} focus
                                <input
                                  type="range"
                                  value={p[k]}
                                  onChange={(e) =>
                                    edit({
                                      [k]: Number(e.target.value),
                                      consent: false,
                                    })
                                  }
                                />
                              </label>
                            ))}
                          </div>
                          {low && (
                            <div className="warning">
                              Photo is {p.source.join(" × ")} px. For sharper
                              results upload at least {dim.join(" × ")} px in
                              this orientation.
                            </div>
                          )}
                        </>
                      )}
                      <div className="row controls">
                        <Select
                          name="Video model"
                          items={["MoDA Fast", "SadTalker"]}
                          value={p.motion}
                          onChange={(motion) => edit({ motion })}
                        />
                        <Select
                          name="Captions"
                          items={["Lower", "Top", "Off"]}
                          value={p.placement}
                          onChange={(placement) => edit({ placement })}
                        />
                      </div>
                      <small>
                        Captions follow your script and estimated pauses. Match
                        the script to your recording. The original MP4 stays
                        clean.
                      </small>
                      {!config.motion && (
                        <aside>
                          Check the server. On Vercel set MOTION_SECRET and
                          redeploy.
                        </aside>
                      )}
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!!p.consent}
                          onChange={(e) => edit({ consent: e.target.checked })}
                        />
                        I have permission to use the face and voice. Upload them
                        to public Hugging Face Spaces for{" "}
                        {p.motion === "MoDA Fast"
                          ? "MoDA Fast with automatic SadTalker backup"
                          : "SadTalker"}
                        . Avoid private media.
                      </label>
                      {primary(
                        "Render with " + p.motion,
                        render,
                        !config.motion || !p.image || !p.consent,
                      )}
                    </>
                  )}
                </>
              )}
              {s === 4 && (
                <>
                  <div className="receipt">
                    <b>
                      {p.resolution} · {p.ratio} · {length.toFixed(1)}s
                    </b>
                    <small>
                      Previewing{" "}
                      {p.cut === "clean" ? "original MP4" : "custom captions"}
                    </small>
                  </div>
                  {primary("Save original MP4", () =>
                    p.cut === "clean"
                      ? save(p.movie, "presenter.mp4")
                      : exportFile("clean"),
                  )}
                  {p.subtitle && (
                    <>
                      <div className="row controls">
                        <Select
                          name="Caption position"
                          value={p.placement}
                          items={["Lower", "Top", "Off"]}
                          onChange={(placement) => edit({ placement })}
                        />
                        <button onClick={() => exportFile("srt")}>
                          Save SRT
                        </button>
                      </div>
                      {p.placement !== "Off" && (
                        <button
                          className="primary finish"
                          onClick={() => exportFile("styled")}
                        >
                          Save MP4 with {p.placement.toLowerCase()} captions
                        </button>
                      )}
                    </>
                  )}
                  <button
                    className="link manual"
                    onClick={() => exportFile("raw")}
                  >
                    Save raw MP4
                  </button>
                  <button className="link manual" onClick={render}>
                    Refresh result
                  </button>
                  {audioPlayer}
                  <button
                    className="link manual"
                    onClick={() =>
                      save(
                        new Blob([script], { type: "text/plain" }),
                        "script.txt",
                      )
                    }
                  >
                    Save script
                  </button>
                  <small>
                    {p.actualModel} video ID · {p.id}
                  </small>
                </>
              )}
              {s > 0 && s < 4 && !p.request && !p.job && (
                <button
                  className="link back"
                  onClick={() => edit({ step: s - 1, consent: false })}
                >
                  <ArrowLeft />
                  Back to {steps[s - 1].toLowerCase()}
                </button>
              )}
            </fieldset>
          </section>
          <Preview
            p={p}
            edit={edit}
            disabled={block}
            track={track}
            movie={movie}
          />
        </div>
        <footer>
          <ShieldCheck /> One draft saved on this device. Download your files
          before starting a new video.
        </footer>
      </main>
      {modal && (
        <div className="overlay" onClick={() => show(false)}>
          <section
            role="dialog"
            aria-label="Studio setup"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="close link" onClick={() => show(false)}>
              <X />
            </button>
            <h2>Connections</h2>
            <p>
              Set service keys in .env.local or in Vercel. Restart or redeploy
              after saving.
            </p>
            {Object.entries({
              motion: "MoDA Fast · SadTalker",
              gemini: "GEMINI_API_KEY",
              groq: "GROQ_API_KEY",
              eleven: "ELEVENLABS_API_KEY",
            }).map(([k, v]) => (
              <div key={k} className="row config">
                <small>{v}</small>
                <b>{config[k] ? "Configured" : "Missing"}</b>
              </div>
            ))}
            <p>
              Free shared GPU ·{" "}
              {config.hf ? "HF_TOKEN configured" : "guest quota"}. Check{" "}
              <a
                href="https://huggingface.co/spaces/multimodalart/MoDA-fast-talking-head"
                target="_blank"
                rel="noreferrer"
              >
                Space availability
              </a>
              . HF_TOKEN is optional for your own quota. Groq, Gemini and
              ElevenLabs are optional.
            </p>
            {primary("Return to studio", () => show(false))}
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
