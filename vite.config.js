import { loadEnv } from "vite";
import { localAPI } from "./local-api.js";
export default {
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 2600 },
  plugins: [
    {
      name: "studio-functions",
      configureServer(server) {
        Object.assign(
          process.env,
          loadEnv("development", process.cwd(), [
            "GROQ_API_KEY",
            "GEMINI_API_KEY","GEMINI_TTS_MODEL","GEMINI_SCRIPT_MODEL","MOTION_SECRET",
            "HF_TOKEN",
            "ELEVENLABS_API_KEY",
          ]),
        );
        server.middlewares.use("/api/studio", localAPI);
      },
    },
  ],
};
