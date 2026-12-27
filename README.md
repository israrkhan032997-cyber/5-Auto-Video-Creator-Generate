# Framewell Cloud

Framewell turns a portrait and a voice recording into a short presenter video. You can draft a script, choose a voice and export an MP4 with captions or download the subtitles separately.

## Live Demo

[Open Framewell Presenter Studio](https://5-auto-video-creator-generate-one.vercel.app/)

## Website Overview

![Framewell export screen showing a vertical video preview, caption placement and MP4 and SRT downloads](docs/studio-overview.webp)

The preview shows a 12.8 second video in 9:16 format at 720p. You can save the original video before choosing where captions appear.

## Tech Stack

| Component | Technology |
| --- | --- |
| Interface | React, JavaScript, Vite and CSS |
| Server | Node.js and Vercel Functions |
| Script writing | Groq and Gemini |
| Speech | ElevenLabs, Gemini, Microsoft Edge and Kokoro |
| Portrait animation | MoDA Fast and SadTalker on Hugging Face Spaces |
| Video export | FFmpeg with libx264 and libass |

## Getting Started

Install Git, Node.js 24 LTS and FFmpeg. Make sure the `ffmpeg` command works in your terminal.

1. Clone the repository and install the dependencies.

   ```sh
   git clone https://github.com/israrkhan032997-cyber/5-Auto-Video-Creator-Generate.git
   cd 5-Auto-Video-Creator-Generate
   npm ci --ignore-scripts
   ```

2. Copy `.env.example` to `.env.local` in the project folder. On Windows, run `copy .env.example .env.local` in Command Prompt. On macOS or Linux, run `cp .env.example .env.local`. Add the keys for the services you use.

3. Run the tests, build the interface and start the server.

   ```sh
   npm test
   npm run build
   npm start
   ```

4. Open [the local studio](http://127.0.0.1:4188). For a first test, write a short script, record your voice and use a portrait you have permission to animate.

Restart the server after changing keys. Run `npm run build` again after editing the interface.

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `HF_TOKEN` | Uses your Hugging Face account for shared GPU requests. Guest access is limited. |
| `GROQ_API_KEY` | Generates the first script draft. |
| `GEMINI_API_KEY` | Enables Gemini for scripts and speech. |
| `ELEVENLABS_API_KEY` | Enables ElevenLabs voices. |
| `MOTION_SECRET` | Signs video requests on Vercel when `HF_TOKEN` is absent. Use a private random value. |
| `GEMINI_SCRIPT_MODEL` | Optionally selects a different Gemini text model. |
| `GEMINI_TTS_MODEL` | Optionally selects a compatible Gemini speech model. |

You can write your own script and record narration without provider keys. Kokoro runs in the browser after downloading its voice model. Both animation models use shared GPU time, so switching models may still leave you waiting for quota to reset.

## Deployment

Import the repository into Vercel as a Vite project. Keep the build settings in [vercel.json](vercel.json). Set the required server variables in Vercel and redeploy.

The studio has no built in login. Protect access to the API before connecting paid accounts. Keep secrets out of Git and variables prefixed with `VITE_`.

See [project notes](PROJECT.md) for provider limits and [the Windows guide](QUICK-START.txt) for setup in Roman Urdu.
