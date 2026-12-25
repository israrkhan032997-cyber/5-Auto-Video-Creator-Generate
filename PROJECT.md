# Processing notes

Groq runs first when configured. Missing credentials, incomplete responses and provider errors can trigger Gemini. Manual drafting is always available. The interface shows the provider that returned the draft.

Cloud voice selection tries the chosen provider, then later available providers in the displayed order. The same preset position preserves the female or male category. A fallback may sound different. Listen and approve before rendering. Selecting Kokoro or My voice avoids cloud speech synthesis. The script can be shared with each cloud voice service attempted. Keep paid keys out of the environment if you want to avoid paid voice use.

The server uploads a cropped JPEG and mono WAV to the selected public Space, then reads Gradio events. Only an approved render submits media. On a model error the app may re-upload the same media to a backup. Stopping status checks may leave cloud jobs running. A duplicate attempt may consume extra GPU time. Public operators may retain uploads and results. Use only media you can share and have permission to animate.

- Primary MoDA Fast uses https://huggingface.co/spaces/multimodalart/MoDA-fast-talking-head with original emotion and CFG 1.2.
- Backup SadTalker uses https://huggingface.co/spaces/UnitedK/my-sadtalker then https://huggingface.co/spaces/MaxMind/SadTalker if needed. Full-frame preprocessing preserves surroundings. Pose 0, batch 2, 256 face processing, still mode and face enhancer off.
- A quota failure can affect all Spaces. The queue may outlast a serverless request. Output URLs expire. Download immediately. See https://huggingface.co/docs/hub/spaces-zerogpu for shared compute limits.

The preview shows the input crop. Models may reframe faces. FFmpeg targets 720p or 1080p at 9:16, 16:9 or 1:1 by scaling and center cropping. Resizing cannot reconstruct missing detail. Raw download preserves the returned media. SRT and styled MP4 use script groups timed approximately to recording duration and nearby pauses. Lower leaves roughly 16 percent below the captions. Top leaves about 9.5 percent above. Check each final crop and cue.

Live Space input schemas were inspected. Automated and browser checks use mock responses for cloud jobs and real FFmpeg for fixture exports. The test environment could not resolve the Edge speech host. Live generation quality, cloud model speed, private keys, Windows-native launch and Vercel deployment require separate verification. The draft uses a new storage key so incompatible previous jobs do not resume. Old folders can remain in place.
