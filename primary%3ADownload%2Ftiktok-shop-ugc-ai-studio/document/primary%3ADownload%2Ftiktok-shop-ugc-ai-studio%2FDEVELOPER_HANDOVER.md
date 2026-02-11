
# PROJECT HANDOVER: UGC AI ENGINE

## Overview
This application is a specialized UGC (User Generated Content) automation engine designed for TikTok Shop products. It uses a multimodal pipeline:
1. **Research Phase**: Analyzes a URL + Optional Screenshot to build a hardware profile.
2. **Scripting Phase**: Generates a 3-scene conversion-focused script.
3. **Synthesis Phase**: Generates high-fidelity product images and TTS audio.
4. **Assembly Phase**: Renders the video using an HTML5 Canvas-based Cinematic Motion Engine.

## Tech Stack
- **Framework**: React 19 (ESM based).
- **Styling**: Tailwind CSS + Space Grotesk/JetBrains Mono fonts.
- **Service Layer**: `GeminiService.ts` (Abstraction point for all AI calls).
- **Zipping**: `JSZip` for source export.
- **Rendering**: Canvas API with `MediaRecorder` for WebM export.

## Migration Guide: Removing Gemini
To replace the Google AI dependencies, modify `services/geminiService.ts`:

### 1. Text & Research (Replacing Gemini 3 Flash)
- **Target**: NVIDIA NIM (Llama 3 / Mistral) or OpenAI (GPT-4o).
- **Action**: Replace `ai.models.generateContent` with a standard `fetch` call to the target API endpoint. Use the existing `responseSchema` as a guide for the JSON structure.

### 2. Image Synthesis (Replacing Gemini 2.5 Flash Image)
- **Target**: NVIDIA Edify, Stability AI, or DALL-E 3.
- **Action**: Swap the logic in `generateImage()`. Most providers return a Base64 string or a URL. Ensure the aspect ratio is maintained at 9:16.

### 3. Speech Synthesis (Replacing Gemini TTS)
- **Target**: ElevenLabs or OpenAI TTS.
- **Action**: Replace `generateTTS()`. You will need to decode the returned audio (usually MP3 or WAV) into an `AudioBuffer`. See `utils/audioUtils.ts` for helper logic.

## Project Structure
- `/App.tsx`: Main workflow controller and UI.
- `/services/geminiService.ts`: **MODIFY THIS FILE FIRST.**
- `/components/`: UI building blocks.
- `/types.ts`: Shared interfaces.
