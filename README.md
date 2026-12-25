# Framewell Cloud

React and Vite presenter studio. Groq writes the first draft with Gemini as backup. ElevenLabs, Gemini, Microsoft Edge and Kokoro each offer two female and two male voice presets. Users may also record or upload a take. MoDA Fast runs on shared Hugging Face GPUs and SadTalker provides a second route.

## Windows

Read QUICK-START.txt for Roman Urdu instructions. Extract the Windows archive into a fresh folder. It includes a compiled UI and bundled Node server. Node 24 LTS and FFmpeg with libass and libx264 on PATH are recommended. Run Start-Windows.cmd and keep the console open. No Python or local CUDA models are needed.

## Source and local development

Use the source archive separately. Copy .env.example to .env.local and fill only the providers you need. Run in the root folder in this order.

    npm ci --ignore-scripts
    npm test
    npm run build
    npm start

Visit http://127.0.0.1:4188 and restart after key changes. Rebuild after modifying the UI. To regenerate the optional Windows bundle use npm run bundle. If you modify server code, rebuild the bundle or run npm start directly.

## Configuration

| Variable | Use |
|---|---|
| HF_TOKEN | Optional on Windows. Personal free account recommended for shared GPU time. Guest requests share network limits. |
| GROQ_API_KEY | Primary script model, GPT-OSS 120B |
| GEMINI_API_KEY | Script fallback and voice, one key |
| ELEVENLABS_API_KEY | Eleven Multilingual v2 |
| MOTION_SECRET | Stable private server signing value for Vercel if HF_TOKEN is absent. Local launcher creates .env.motion when needed. |
| GEMINI_SCRIPT_MODEL | Optional override for gemini-flash-latest |
| GEMINI_TTS_MODEL | Optional override for gemini-3.8-flash-tts, requires compatible Google Interactions audio output |

Microsoft Edge speech uses an unofficial client for the Read Aloud service and can fail on some networks. Kokoro synthesizes English locally after downloading the model. All cloud services depend on account permissions, network and availability. Verify the pricing and quota settings on each account, particularly before enabling paid billing. No private keys are included.

## Vercel deployment

1. Extract Framewell-Cloud-Source.zip. Keep package.json, vercel.json, fonts, api, lib and public at the repository root. Commit source and lockfile to your private GitHub repository. Never upload .env.local, .env.motion or access tokens.
2. Import into Vercel using Vite and Node 24. Keep the supplied install and build commands. First deploy with no keys to inspect the interface.
3. Enable access protection for production and previews before adding keys. Check anonymously that /api/studio is protected. The studio has no built-in login. Anyone with access can consume credits and GPU quota. In-memory limits are per server instance. Public apps need authentication and durable usage limits.
4. Set server variables in the Vercel environment. Include HF_TOKEN or set MOTION_SECRET to a random server-only value. Generate one locally if needed.

       node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

5. Redeploy. Check Setup, test a short clip with authorized media and verify captions, speech and aspect ratio. Never put secrets in VITE_ variables. The setup indicators check presence only. Vercel function time, memory, and transfer limits can interrupt large renders. Download the raw result if finishing fails.

See PROJECT.md for providers, validation and limitations.
