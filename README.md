# 🌸 FRIDAY AI VTUBER — Autonomous Multilingual AI VTuber Companion

[![React](https://img.shields.io/badge/React-19.1-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.3-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PixiJS](https://img.shields.io/badge/PixiJS-v7-E72264?logo=pixijs&logoColor=white)](https://pixijs.com/)
[![Live2D](https://img.shields.io/badge/Live2D-Cubism%204-00A499)](https://www.live2d.com/)
[![Zustand](https://img.shields.io/badge/Zustand-v5-4338CA)](https://zustand-demo.pmnd.rs/)
[![Local LLM](https://img.shields.io/badge/LLM-Qwen%202.5%20Coder%207B-412991)](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Friday AI VTuber** is a fully interactive, production-ready, hands-free AI VTuber companion designed for real-time natural conversation. Running on a privacy-first local architecture, Friday combines local LLM reasoning (Qwen 2.5 Coder 7B via LM Studio), real-time Web Audio API lip-synchronization, Live2D Cubism 4 rendering via PixiJS, hands-free Web Speech STT, smart online/offline TTS voice switching, and local-first persistence via IndexedDB.

---

## 📑 Table of Contents

- [Architectural Overview](#-architectural-overview)
- [Key Features & Capabilities](#-key-features--capabilities)
- [System Requirements & Prerequisites](#-system-requirements--prerequisites)
- [Project Directory Structure](#-project-directory-structure)
- [Quick Start Guide](#-quick-start-guide)
- [Full Installation & Local Setup](#-full-installation--local-setup)
- [Production Deployment Guide](#-production-deployment-guide)
  - [1. Building for Production](#1-building-for-production)
  - [2. Serving with Node.js Production Runner](#2-serving-with-nodejs-production-runner)
  - [3. Process Management (PM2)](#3-process-management-pm2)
  - [4. Nginx Reverse Proxy Configuration](#4-nginx-reverse-proxy-configuration)
  - [5. Containerized Deployment (Docker & Compose)](#5-containerized-deployment-docker--compose)
- [Voice & Audio Engine Architecture](#-voice--audio-engine-architecture)
- [Live2D Avatar & Animation Priority Hierarchy](#-live2d-avatar--animation-priority-hierarchy)
- [LLM & Backend Proxy Configuration](#-llm--backend-proxy-configuration)
- [Configuration Reference & Environment Variables](#-configuration-reference--environment-variables)
- [Troubleshooting & FAQs](#-troubleshooting--faqs)
- [Licensing & Credits](#-licensing--credits)

---

## 🏛 Architectural Overview

Friday operates as a coordinated 3-tier local-first system:

```mermaid
flowchart TB
    subgraph Client ["Client Browser (React 19 + TypeScript + PixiJS)"]
        UI["3-Column Responsive UI\n(50% - 200% Zoom Resilient)"]
        Live2D["Live2D Cubism 4 Canvas\n(PixiJS v7 + WebGL2)"]
        STT["Web Speech Recognition\n(Hands-Free STT Loop)"]
        TTS["Audio Engine & Web Audio API\n(Real-Time RMS LipSync)"]
        Store["Zustand Store + IndexedDB\n(Permanent Chat History & Memories)"]
    end

    subgraph Bridge ["Node.js Continuous Bridge Server (:3001)"]
        Logger["Real-time Console Logger\n(Input/Output Stream Tracker)"]
        TTSProxy["TTS Proxy Endpoint (/api/tts)\n(ElevenLabs Fallback & Abort Manager)"]
        AbortMgr["Request Abort Controller\n(Immediate Cancellation on Client Stop)"]
    end

    subgraph Inference ["Local AI Inference Runtime (:1234)"]
        LMStudio["LM Studio Server / OpenAI API"]
        Model["Qwen 2.5 Coder 7B Instruct GGUF\n(Model weights in C:/Users/Aditya/Downloads/NLP/llm model)"]
    end

    subgraph CloudAudio ["Online Voice Provider"]
        ElevenLabs["ElevenLabs Text-to-Speech API\n(eleven_multilingual_v2)"]
    end

    STT -->|Final Transcript| UI
    UI -->|Stream Chat Request| Bridge
    Bridge -->|Proxy SSE Stream| Inference
    Inference -->|SSE Tokens| Bridge
    Bridge -->|SSE Chunks| UI
    UI -->|Trigger Speech| TTS
    TTS -->|Fetch Audio Stream| Bridge
    Bridge -->|Proxy to ElevenLabs| ElevenLabs
    TTS -.->|Offline Fallback| WinTTS["Windows Speech API\n(Local Natural Voice)"]
    TTS -->|MediaElementSource Analyser| Live2D
    UI <-->|Sync State & History| Store
```

---

## ✨ Key Features & Capabilities

### 1. Hands-Free Voice Conversation Loop
- **Continuous Voice State Machine**: Seamless cycles: `idle → listening → processing → speaking → listening`.
- **Anti-Echo Guard**: Employs an instant synchronous reference (`isSpeakingLiveRef`) to ensure the microphone ignores Friday's own voice during playback, preventing feedback loops.
- **Configurable Silence Detection**: Natural debounce (default 1000ms) finalizes complete thoughts before generating answers.

### 2. Live2D Cubism 4 Avatar Engine
- **Centred Auto-Framing**: Dynamically computes viewport boundaries to ensure the character's head, shoulders, and arms are visibly framed without distortion across all window sizes.
- **Real-Time Lip-Sync**: Decoupled from thinking states; utilizes Web Audio API (`AnalyserNode`) to sample genuine audio amplitude (RMS) from speech audio elements, animating `ParamMouthOpenY` in real time.
- **Smooth Mouse & Gaze Tracking**: Linear interpolation (`lerp`) smoothly guides Friday's eyes and head toward the cursor, returning gently to forward center when inactive.
- **Multi-Tier Action Priority Hierarchy**: 6-level conflict resolution prevents robotic snapping or interruption of active speech.

### 3. Smart Online/Offline Multi-Voice Engine
- **Three Voice Personas**:
  - **FRIDAY** (Default): Confident, helpful, friendly.
  - **Jessica**: Bright, expressive, energetic.
  - **Rachel**: Calm, warm, composed.
- **Dual-Engine Fallback**: Automatically switches to Windows offline speech voices if network drops or ElevenLabs API quota is exceeded, with non-intrusive status alerts.
- **Isolated Voice Previews**: Sample profiles instantly without polluting the active conversation history or triggering Live2D gestures.

### 4. Local AI Intelligence & Fast Streaming
- **Powered by Qwen 2.5 Coder 7B Instruct**: Loaded via LM Studio as a quantized GGUF (`q4_k_m`), providing rapid token generation and reasoning on consumer GPUs.
- **Instant Client & Server Abort**: Clicking "Stop" instantly aborts both the browser fetch stream and the upstream LLM computation via `AbortController`.
- **Multilingual Code-Switching**: Speaks natural Hindi, Marathi, and English (Hinglish/Marathlish) with Indian cultural idioms.

### 5. Resilient Layout (50% to 200% Zoom)
- **Dynamic CSS Typography System**: Global CSS custom properties (`--text-xs` to `--text-2xl`) scale effortlessly across Small (14px), Medium (16px), Large (18px), and X-Large (20px).
- **Proportional Column Layout**:
  - **Left (~19%)**: Navigation, conversation grouping, search, relationship badge, settings.
  - **Center (~41%)**: Centered Live2D avatar, ambient glow, action pills, audio visualizer.
  - **Right (~40%)**: Chat interface, code blocks, live response streaming, voice controls.

### 6. Relationship, Sentiment & Memory Management
- **8 Emotional Mood States**: Khush (Happy), Pyaar (Loving), Sharmili (Shy), Chintit (Worried), Utsahit (Excited), Shant (Calm), Chanchal (Playful), and Ruthi (Pouty).
- **Affection & Trust Meters**: Unlocks relationship tiers (Stranger → Acquaintance → Friend → Close Friend → Best Friend → Love Interest → Soulmate).
- **Interactive Memory Management**: Automatic extraction of user facts, preferences, and events with full inline editing, manual creation, and deletion via `RelationshipPanel`.

---

## 💻 System Requirements & Prerequisites

### Minimum Hardware
- **Processor**: Intel Core i5 (8th Gen+) / AMD Ryzen 5 3600+
- **RAM**: 8 GB RAM minimum (16 GB recommended for running 7B Q4_K_M GGUF model smoothly).
- **GPU**: NVIDIA GTX 1060 (6GB) / RTX 2060+ or Apple Silicon (M1/M2/M3) for GPU-accelerated LLM inference.
- **Audio**: Working Microphone and Stereo Speakers / Headphones.
- **Display**: 1280x720 minimum resolution (1920x1080 recommended).

### Software Prerequisites
1. **Operating System**: Windows 10/11 (fully tested with Windows Native Speech), macOS, or Linux.
2. **Node.js**: `v18.0.0` or higher (`v20.x` LTS recommended). Verify with:
   ```bash
   node -v
   npm -v
   ```
3. **LM Studio**: Required for running the local Qwen model. Download from [lmstudio.ai](https://lmstudio.ai/).
   - Ensure the `lms` CLI is enabled in your PATH (Settings → Install CLI).
   - Alternatively, any OpenAI-compatible server (Ollama, vLLM, LocalAI) can be used.

---

## 📂 Project Directory Structure

```
AI-tuber/
├── README.md                           # Master Project Documentation & Deployment Guide
├── start.bat                           # Windows One-Click Full-System Launcher
├── doc.md                              # Internal Architectural Reference
│
└── miya-app/                           # Main Application Workspace
    ├── package.json                    # Project metadata, dependencies & scripts
    ├── vite.config.ts                  # Vite config (proxies for :3001, :1234, :11434)
    ├── tsconfig.json                   # TypeScript configuration
    ├── backend-server.js               # Node.js bridge proxy (port 3001) & TTS proxy
    ├── dev.js                          # Concurrent launcher (LM Studio + Backend + Vite)
    ├── start-model.bat                 # Helper to boot LM Studio server & load model
    ├── status-model.bat                # Helper to check LM Studio model state
    │
    ├── llm model/                      # Local GGUF Model Weights Directory
    │   └── qwen2.5-coder-7b-instruct-q4_k_m.gguf  # 4.68 GB quantized model file
    │
    ├── public/
    │   └── live2d/
    │       └── miya/                   # Live2D Cubism 4 Model Assets
    │           ├── miya.model3.json    # Model manifest & parameter groups
    │           ├── miya.moc3           # Binary Cubism moc file
    │           ├── textures/           # High-resolution character sprite textures
    │           ├── motions/            # Character motion groups (Idle, Happy, etc.)
    │           └── physics3.json       # Hair, eye, and accessory physics
    │
    └── src/
        ├── App.tsx                     # Main application orchestrator
        ├── main.tsx                    # React root entry point
        ├── index.css                   # Dynamic typography & Tailwind styles
        │
        ├── components/
        │   ├── Live2DCanvas.tsx        # PixiJS + Live2D rendering component
        │   ├── ChatInterface.tsx       # Chat panel, streaming bubbles, action controls
        │   ├── SettingsPanel.tsx       # Comprehensive modal for audio, LLM & UI config
        │   ├── RelationshipPanel.tsx   # Affection metrics, milestones & memory editor
        │   ├── VoiceControls.tsx       # Bottom bar mic & waveform status controls
        │   ├── VoiceSelector.tsx       # Header dropdown for voice profiles (FRIDAY/Jessica/Rachel)
        │   ├── ParticleBackground.tsx  # Ambient floating GPU-accelerated cyber particles
        │   ├── SubtitleOverlay.tsx     # Closed-caption overlay for speech recognition
        │   ├── chat/
        │   │   ├── ChatComposer.tsx    # Auto-expanding textarea with Enter/Ctrl+Enter modes
        │   │   └── MessageBubble.tsx   # Markdown message renderer with code highlighting
        │   ├── layout/
        │   │   └── AppLayout.tsx       # Responsive 3-column layout container
        │   └── sidebar/
        │       └── ChatSidebar.tsx     # Grouped conversation history drawer
        │
        ├── hooks/
        │   ├── useVoiceConversation.ts # Hands-free voice conversation state machine
        │   ├── useSpeechRecognition.ts # Continuous Web Speech STT with silence debounce
        │   ├── useSpeechSynthesis.ts   # Unified TTS wrapper with smart fallback
        │   ├── useMiyaChat.ts          # Core chat pipeline, emotion triggers & AbortController
        │   ├── useLive2D.ts            # Live2D lifecycle, motions, gestures & zoom
        │   └── useConversations.ts     # Conversation switching, titles, import/export
        │
        ├── services/
        │   ├── live2dService.ts        # PixiJS application, Web Audio analyser, lip-sync
        │   ├── speechService.ts        # ElevenLabs REST caller & browser TTS wrappers
        │   ├── ollamaService.ts        # Multi-backend chat caller (Bridge, LM Studio, Ollama)
        │   └── expressionManager.ts    # Sentiment-to-motion mapping rules
        │
        ├── store/
        │   ├── useMiyaStore.ts         # Global Zustand state (messages, settings, relationship)
        │   └── conversationStore.ts    # Conversation metadata store
        │
        ├── db/
        │   └── chatDB.ts               # Local-first IndexedDB wrapper (friday-chat-db)
        │
        ├── types/                      # TypeScript definitions (Live2D, speech, store)
        └── utils/
            ├── emotionDetector.ts      # Sentiment analysis & jealousy detection
            ├── voiceProfiles.ts        # Official ElevenLabs IDs & offline voice matcher
            ├── systemPrompt.ts         # Character system prompt builder
            └── moodConfig.ts           # Mood colors, badges, and Hindi labels
```

---

## ⚡ Quick Start Guide (Windows)

The repository includes pre-configured automation scripts for rapid deployment on Windows:

1. **Place Model Weights**:
   Ensure `qwen2.5-coder-7b-instruct-q4_k_m.gguf` is located at:
   ```
   C:\Users\Aditya\Downloads\NLP\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf
   (Relative from miya-app: ..\..\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf)
   ```
2. **Install Dependencies**:
   Open a terminal in the project root:
   ```powershell
   cd miya-app
   npm install
   ```
3. **Launch the Application**:
   Double-click `start.bat` in the root folder, or execute:
   ```powershell
   npm start
   ```
   *The launcher will automatically start LM Studio server, load the Qwen model into memory, start the backend bridge on port 3001, and launch the Vite frontend.*
4. **Access the Web Dashboard**:
   Open your browser to:
   ```
   http://localhost:5173
   ```

---

## 🛠 Full Installation & Local Setup

### Step 1: Clone the Repository
```bash
git clone https://github.com/your-username/AI-tuber.git
cd AI-tuber/miya-app
```

### Step 2: Install Node.js Dependencies
```bash
npm install
```

### Step 3: Configure Local LLM (LM Studio)
1. Install [LM Studio](https://lmstudio.ai/).
2. Place the GGUF model inside `C:\Users\Aditya\Downloads\NLP\llm model\`:
   ```bash
   # Path: C:\Users\Aditya\Downloads\NLP\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf
   # Relative from miya-app: ..\..\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf
   ```
3. In LM Studio, go to the **Developer / Local Server** tab:
   - Ensure the server port is set to `1234`.
   - Enable **CORS**.
   - Load the `qwen2.5-coder-7b-instruct` model.
4. Alternatively, use the automated batch script:
   ```powershell
   npm run model:start
   ```

### Step 4: Configure ElevenLabs Online Voice (Optional)
Online voice is pre-configured with official voice profiles. If you wish to use your own ElevenLabs account:
1. Open the web application and click the **Settings** icon (gear) in the bottom-left.
2. Navigate to the **Speech (TTS)** tab.
3. Enter your **ElevenLabs API Key**.
4. Choose your preferred voice mode:
   - **Smart Auto (Recommended)**: Uses ElevenLabs when online; seamlessly switches to Windows offline speech if disconnected or quota runs out.
   - **Online Only**: Uses ElevenLabs exclusively.
   - **Offline Only**: Strictly uses local Windows speech synthesis (zero API cost, works without internet).

---

## 🚀 Production Deployment Guide

### 1. Building for Production

Compile TypeScript and build the optimized production assets with Vite:

```bash
cd miya-app
npm run build
```

This generates an optimized, minified bundle in `miya-app/dist/`:
- `dist/index.html` (HTML shell)
- `dist/assets/*.js` (code-split bundles)
- `dist/assets/*.css` (Tailwind CSS custom properties)
- `dist/live2d/` (Live2D Cubism model textures and assets)

To preview the production build locally:
```bash
npm run preview
```

---

### 2. Serving with Node.js Production Runner

For production environments, serve the static frontend alongside the backend bridge server using a minimal production runner script:

Create `miya-app/prod-server.js`:

```javascript
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startBackendServer } from './backend-server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, 'dist');
const FRONTEND_PORT = process.env.PORT || 8080;

// 1. Start the API & TTS Bridge Server on port 3001
startBackendServer();

// MIME Types Map
const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.moc3': 'application/octet-stream',
  '.model3.json': 'application/json',
  '.physics3.json': 'application/json',
  '.woff2': 'font/woff2',
};

// 2. Static File Server for SPA
const server = http.createServer((req, res) => {
  let filePath = path.join(DIST_DIR, req.url.split('?')[0]);
  
  if (req.url === '/' || !path.extname(filePath)) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        fs.readFile(path.join(DIST_DIR, 'index.html'), (err2, fallback) => {
          if (err2) {
            res.writeHead(500);
            res.end('Error loading application');
          } else {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(fallback, 'utf-8');
          }
        });
      } else {
        res.writeHead(500);
        res.end(`Server Error: ${err.code}`);
      }
    } else {
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000',
      });
      res.end(content, 'utf-8');
    }
  });
});

server.listen(FRONTEND_PORT, '0.0.0.0', () => {
  console.log(`[Production] Friday AI VTuber is live at http://localhost:${FRONTEND_PORT}`);
});
```

Run with:
```bash
node prod-server.js
```

---

### 3. Process Management (PM2)

To keep both services running 24/7 with automatic restarts on crash or reboot, use **PM2**:

1. Install PM2 globally:
   ```bash
   npm install -g pm2
   ```
2. Create `ecosystem.config.cjs` in `miya-app/`:
   ```javascript
   module.exports = {
     apps: [
       {
         name: 'friday-backend',
         script: './backend-server.js',
         cwd: './miya-app',
         env: {
           NODE_ENV: 'production',
           PORT: 3001,
         },
         restart_delay: 3000,
         max_memory_restart: '500M',
       },
       {
         name: 'friday-frontend',
         script: 'npx',
         args: 'vite preview --port 8080 --host 0.0.0.0',
         cwd: './miya-app',
         env: {
           NODE_ENV: 'production',
         },
         restart_delay: 3000,
       },
     ],
   };
   ```
3. Start the services:
   ```bash
   pm2 start ecosystem.config.cjs
   pm2 save
   pm2 startup
   ```

---

### 4. Nginx Reverse Proxy Configuration

When hosting on a Linux / VPS server or exposing the application across a local network, place Nginx in front of the application:

```nginx
server {
    listen 80;
    server_name friday.local your-domain.com;

    # Static Frontend SPA
    location / {
        root /var/www/friday-app/dist;
        index index.html;
        try_files $uri $uri/ /index.html;
        
        # Static asset caching
        location ~* \.(js|css|png|jpg|jpeg|gif|svg|ico|woff2|moc3)$ {
            expires 30d;
            add_header Cache-Control "public, no-transform";
        }
    }

    # Backend Bridge API & TTS Proxy
    location /api/backend/ {
        proxy_pass http://127.0.0.1:3001/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        
        # SSE streaming settings
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
    }

    # LM Studio API Proxy
    location /api/lmstudio/ {
        proxy_pass http://127.0.0.1:1234/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_buffering off;
        proxy_read_timeout 300s;
    }
}
```

---

### 5. Containerized Deployment (Docker & Compose)

For cloud or container environments with external LLM endpoints:

`Dockerfile`:
```dockerfile
# Stage 1: Build Frontend
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Production Runtime
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --only=production
COPY --from=builder /app/dist ./dist
COPY backend-server.js ./
COPY prod-server.js ./

EXPOSE 8080 3001
CMD ["node", "prod-server.js"]
```

`docker-compose.yml`:
```yaml
version: '3.8'

services:
  friday-app:
    build:
      context: ./miya-app
      dockerfile: Dockerfile
    ports:
      - "8080:8080"
      - "3001:3001"
    environment:
      - PORT=8080
      - LM_STUDIO_URL=http://host.docker.internal:1234
    extra_hosts:
      - "host.docker.internal:host-gateway"
    restart: unless-stopped
```

---

## 🎙 Voice & Audio Engine Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        USER SPEECH INPUT (STT)                         │
│                                                                        │
│   Microphone ──▶ Web Speech API ──▶ Real-time Interim Transcript       │
│                                           │ (Silence >= 1000ms)        │
│                                           ▼                            │
│                              Finalized User Sentence                   │
│                                           │                            │
│                        isSpeakingLiveRef Guard Checked                 │
└───────────────────────────────────────────┬────────────────────────────┘
                                            │
                                            ▼
┌────────────────────────────────────────────────────────────────────────┐
│                     LM STUDIO / LLM STREAMING CHAT                     │
│                                                                        │
│   Prompt Context + Mood ──▶ Qwen 2.5 Coder ──▶ SSE Streaming Response │
└───────────────────────────────────────────┬────────────────────────────┘
                                            │
                                            ▼
┌────────────────────────────────────────────────────────────────────────┐
│                       SPEECH SYNTHESIS ENGINE (TTS)                    │
│                                                                        │
│                 ┌──────────────────────────────────┐                   │
│                 │ Mode: Online / Auto Fallback     │                   │
│                 └─────────────────┬────────────────┘                   │
│                                   │                                    │
│                 ┌─────────────────┴─────────────────┐                  │
│                 ▼                                   ▼                  │
│        [Online: ElevenLabs]               [Offline: Windows TTS]       │
│        • Proxy: /api/backend/api/tts      • SpeechSynthesisUtterance   │
│        • Fallback: Direct API             • Profile Pitch/Rate matched │
│        • 7s Timeout Controller            • 100% Offline Capability    │
│                 │                                   │                  │
│                 ▼                                   ▼                  │
│        HTMLAudioElement Playback           Native Audio Playback       │
│                 │                                   │                  │
│                 ▼                                   ▼                  │
│       Web Audio AnalyserNode              Harmonic Undulation          │
│                 │                                   │                  │
│                 └─────────────────┬─────────────────┘                  │
│                                   ▼                                    │
│                        LIVE2D MOUTH LIP-SYNC                           │
│                     (Damped ParamMouthOpenY)                           │
└────────────────────────────────────────────────────────────────────────┘
```

### Voice Profiles Table

| Profile | Online Voice ID (ElevenLabs) | Target Offline Match | Pitch Factor | Rate Factor |
|---|---|---|---|---|
| **FRIDAY** *(Default)* | `RABOvaPec1ymXz02oDQi` | Microsoft Zira / Heera / Natural Female | 1.05 | 1.02 |
| **Jessica** | `cgSgspJ2msm6clMCkdW9` | Microsoft Zira / Natural Bright | 1.15 | 1.05 |
| **Rachel** | `21m00Tcm4TlvDq8ikWAM` | Microsoft David / Natural Calm | 0.95 | 0.96 |

---

## 🎭 Live2D Avatar & Animation Priority Hierarchy

To prevent conflicting gestures, glitching mouth parameters, or robotic snapping, all animations obey an explicit **6-tier priority hierarchy**:

```
[Level 6] EMERGENCY / SAFETY STOP
    └── Immediate stop; clears all locks and resets mouth to 0.

[Level 5] USER MANUAL ACTIONS (Priority 3 in Live2D)
    └── Wave 👋, Smile 😊, Laugh 😆, Think 💭, Tap Reactions.
    └── Locks gesture for 2500ms; idle movements cannot interrupt.

[Level 4] ACTIVE SPEAKING & LIP-SYNC
    └── Audio amplitude analysis active; mouth tracks speech volume.
    └── Background contextual gestures cannot break active speech.

[Level 3] CONTEXTUAL EMOTIONAL REACTIONS
    └── Triggered by sentiment analysis on LLM response (greetings, congratulations).
    └── Locks for 1800ms; cannot override manual actions or speech.

[Level 2] LISTENING & THINKING
    └── Subtle head tilt and attentive gaze while user speaks or LLM generates.

[Level 1] IDLE ANIMATIONS
    └── Natural breathing and gentle sway; never interrupts higher tiers.
```

---

## ⚙️ Configuration Reference & Environment Variables

### Global Settings (`SettingsPanel.tsx`)

| Setting | Default | Description |
|---|---|---|
| **User Name** | `Master` | Name Friday uses to address the user. |
| **Language Mode** | `mixed` | Options: `hindi`, `marathi`, `mixed` (Hinglish/Marathlish). |
| **Voice Profile** | `friday` | Active persona (`friday`, `jessica`, `rachel`). |
| **TTS Mode** | `auto` | Options: `auto` (smart fallback), `online`, `offline`. |
| **AI Service Address** | `http://127.0.0.1:1234` | Endpoint for LM Studio or OpenAI-compatible server. |
| **Model Identifier** | `qwen2.5-coder-7b-instruct` | LLM model identifier. |
| **Creativity Level** | `0.8` | Sampling temperature for the model. |
| **Response Length** | `1024` | Maximum tokens generated per response. |
| **Font Size** | `medium` | UI scale (`small`: 14px, `medium`: 16px, `large`: 18px, `xlarge`: 20px). |
| **Enter to Send** | `true` | Send on `Enter` vs `Ctrl+Enter`. |
| **Auto Scroll** | `true` | Automatically scrolls chat to latest streaming token. |
| **Show Timestamps** | `false` | Displays message timestamps in bubbles. |
| **Avatar Size** | `medium` | Model scale multiplier (`small`: 0.8x, `medium`: 1.0x, `large`: 1.25x). |
| **Particle Background** | `true` | GPU-accelerated floating cyber particles toggle. |

---

## ❓ Troubleshooting & FAQs

### 1. LM Studio Server Error / Model Not Found
- **Symptom**: Console reports `Failed to fetch from http://127.0.0.1:1234`.
- **Solution**:
  1. Open LM Studio desktop.
  2. Ensure the Local Server is running on port `1234` with **CORS enabled**.
  3. Verify the model file exists in `C:\Users\Aditya\Downloads\NLP\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf`.
  4. Run `npm run model:status` to inspect CLI model status.

### 2. Microphone Not Hearing Input (STT)
- **Symptom**: Mic button pulses but no transcript appears.
- **Solution**:
  1. Verify browser microphone permissions in Chrome / Edge (`chrome://settings/content/microphone`).
  2. Ensure the application is served over `http://localhost` or `https://` (browsers block Web Speech API on insecure non-localhost HTTP origins).

### 3. Voice is Silent or Audio Fails
- **Symptom**: Friday produces text but no spoken response.
- **Solution**:
  1. Check browser autoplay permissions: Click anywhere on the dashboard to allow audio context resumption.
  2. If using ElevenLabs, check if your API quota has been reached; Friday will automatically notify and fall back to Windows offline voices.
  3. Ensure your system volume is turned on and not muted in the bottom voice controls.

### 4. Live2D Character Blank or Distorted
- **Symptom**: Character canvas is transparent or shows a black box.
- **Solution**:
  1. Ensure WebGL2 is enabled in your browser (`chrome://gpu`).
  2. Verify that files exist in `miya-app/public/live2d/miya/`.
  3. Click the "Reset View" button above the character to restore default zoom and position.

---

## 📜 Licensing & Credits

- **Application Code**: Licensed under the [MIT License](LICENSE).
- **Live2D Cubism SDK**: Live2D assets and runtime belong to [Live2D Inc.](https://www.live2d.com/) and are subject to Live2D's Free/Indie Material License Agreement.
- **AI Model**: [Qwen 2.5 Coder 7B Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) by the Qwen Team, Alibaba Cloud, licensed under the Apache 2.0 license.
- **Voice Technology**: [ElevenLabs](https://elevenlabs.io/) for online multi-voice synthesis and Web Speech Synthesis API.
