@echo off
cd /d "%~dp0"
echo Download Kokoro speech model and four presets from Hugging Face, about 95 MB.
pause
node offline.mjs
pause
