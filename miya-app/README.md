# 🌸 Friday AI VTuber — Frontend & Application Workspace

This directory contains the core React 19 + TypeScript + Vite frontend application, the Live2D PixiJS rendering engine, and the Node.js continuous bridge server for **Friday AI VTuber**.

> 📖 **Full System Architecture & Production Deployment Guide**:  
> Please see the master [Root README.md](../README.md) for complete end-to-end documentation, architectural flowcharts, Nginx configs, Docker setup, and deployment guides.

---

## ⚡ Quick Commands

| Command | Purpose |
|---|---|
| `npm start` | **All-in-One Launcher**: Starts LM Studio server, loads model, starts bridge (:3001), starts Vite (:5173). |
| `npm run dev` | Starts frontend development server only (Vite HMR). |
| `npm run build` | Builds and type-checks the production bundle (`tsc -b && vite build`). |
| `npm run preview` | Serves and tests the local production build. |
| `npm run model:start` | Helper batch script to boot LM Studio CLI and load the Qwen GGUF model. |
| `npm run model:status` | Helper batch script to verify LM Studio model state. |

---

## 📂 Key Subdirectories

- `src/` — React application source code:
  - `components/` — UI components, 3-column layout, Live2D canvas, chat interface, settings, and memory editor.
  - `hooks/` — Custom hooks for voice conversation loop, speech recognition, speech synthesis, and Live2D lifecycle.
  - `services/` — Core engines: `live2dService` (WebGL2 + Web Audio API analyser), `speechService` (ElevenLabs + Web Speech), and `ollamaService` (LLM communication).
  - `store/` — Zustand global state management (`useMiyaStore`, `conversationStore`).
  - `db/` — Local-first IndexedDB persistence (`chatDB.ts`).
- `public/live2d/miya/` — Live2D Cubism 4 character model assets, motions, and textures.
- `llm model/` — Target quantized model weights in `C:\Users\Aditya\Downloads\NLP\llm model` (relative: `..\..\llm model`).
- `backend-server.js` — Node.js continuous streaming logger & ElevenLabs TTS proxy (port 3001).
- `dev.js` — Orchestrator script for developer workflow.

---

For complete installation, production deployment, and troubleshooting details, refer to the [Root Project README](../README.md).
