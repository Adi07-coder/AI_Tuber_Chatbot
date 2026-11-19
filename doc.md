# Friday AI VTuber — Architecture & Developer Documentation

> [!IMPORTANT]
> Build verified ✅ — `npm run build` exits 0, 2579 modules, 0 TS errors (Nov 18 2026)

---

## Project Overview

**Friday AI VTuber** is a real-time, hands-free AI companion running fully locally.  
Stack: React 18 · Vite · TypeScript · Zustand · Node.js · LM Studio (Qwen 2.5 Coder 7B) · ElevenLabs TTS · Live2D (PixiJS + Cubism 4).

**Working directory:** `c:\Users\Aditya\Downloads\NLP\AI-tuber\miya-app`

---

## Directory Structure

```
miya-app/
├── public/
│   └── live2d/miya/          # Live2D model assets (miya.model3.json …)
├── src/
│   ├── App.tsx               # Root component — wires all hooks together
│   ├── components/
│   │   ├── Live2DCanvas.tsx  # PixiJS + pixi-live2d-display renderer
│   │   ├── VoiceControls.tsx # Mic / mute buttons + state-aware UI
│   │   ├── ChatInterface.tsx # Typed chat panel (slide-in)
│   │   ├── SubtitleOverlay.tsx
│   │   ├── SettingsPanel.tsx
│   │   ├── RelationshipPanel.tsx
│   │   ├── FloatingMenu.tsx
│   │   └── ParticleBackground.tsx
│   ├── hooks/
│   │   ├── useVoiceConversation.ts  ← NEW — conversation state machine
│   │   ├── useSpeechRecognition.ts  ← Rewrote — continuous hands-free STT
│   │   ├── useSpeechSynthesis.ts    # TTS (ElevenLabs + browser fallback)
│   │   ├── useMiyaChat.ts           # LM Studio chat pipeline
│   │   └── useLipSync.ts
│   ├── services/
│   │   ├── speechService.ts         # ElevenLabs REST + browser TTS wrappers
│   │   ├── live2dService.ts
│   │   └── expressionManager.ts
│   ├── store/
│   │   └── useMiyaStore.ts          # Zustand — mood, relationship, messages
│   ├── types/
│   │   └── speech.ts                # TTSConfig, SpeechSettings
│   └── utils/
│       ├── systemPrompt.ts          # Friday's character prompt
│       ├── emotionDetector.ts
│       └── moodConfig.ts
├── backend-server.js                # Express proxy → LM Studio :1234
├── dev.js                           # Concurrent dev runner
├── start.bat                        # One-click start (backend + Vite)
└── FRIDAY_AI_VTUBER_DOCUMENTATION.md
```

---

## Hands-Free Voice Conversation System

### Flow Diagram

```mermaid
flowchart TD
    A["User clicks mic"] --> B["startConversation()"]
    B --> C["STT: startListening()"]
    C --> D{"User speaks..."}
    D --> E["Live interim transcript shown"]
    E --> F{"Silence ≥ 1000 ms?"}
    F -- No --> D
    F -- Yes --> G["onFinalTranscript(text)"]
    G --> H["pauseListening() — mic off"]
    H --> I["handleSendMessage(text)\nLM Studio generates response"]
    I --> J["speak(response) — ElevenLabs TTS"]
    J --> K["onSpeakStart → isSpeakingLiveRef=true"]
    K --> L["Friday avatar mouth animates"]
    L --> M["onSpeakEnd → isSpeakingLiveRef=false"]
    M --> N{"Conversation\nstill active?"}
    N -- Yes --> O["resumeListening() 400 ms delay"]
    O --> C
    N -- No --> P["idle"]
    Q["User clicks Stop"] --> R["stopConversation()"]
    R --> P
```

### Anti-Echo Guard

`isSpeakingLiveRef` is a `useRef<boolean>` (not React state) so the STT `onresult` closure can synchronously discard any audio results captured during TTS playback, preventing Friday from responding to her own voice.

---

## Key Files

### `src/hooks/useVoiceConversation.ts` ← Coordinator
Owns the full conversation state machine. Internally creates both `useSpeechRecognition` and `useSpeechSynthesis`. Exposes:

| Return value | Purpose |
|---|---|
| `isConversationActive` | True while voice loop is running |
| `conversationState` | `idle\|listening\|processing\|speaking\|error\|stopped` |
| `startConversation()` | Activate voice loop |
| `stopConversation()` | Deactivate voice loop |
| `speak(text)` | For typed-chat TTS (outside voice loop) |

### `src/hooks/useSpeechRecognition.ts` ← STT Engine
Complete rewrite. Features:
- Self-contained Web Speech API type declarations (no reliance on TS DOM lib gaps)
- `continuous = true` with auto-restart on `onend`
- 1000 ms silence debounce before finalizing a sentence
- Accumulates multiple final segments into one submission
- Duplicate submission guard via `lastSubmittedRef`
- `pauseListening()` / `resumeListening()` public API
- Discards results while `isSpeakingRef.current === true`

### `src/hooks/useSpeechSynthesis.ts` ← TTS Engine
- Calls `speakWithElevenLabs()` (primary) → auto-fallback to browser TTS
- `onSpeakStart` / `onSpeakEnd` callbacks used by voice conversation
- `cancelRef` allows immediate interruption

### `src/components/VoiceControls.tsx`
State-aware UI:

| State | Button color | Waveform | Status text |
|---|---|---|---|
| idle | Glass | — | — |
| listening | Red gradient + pulse rings | Red bars | "Listening..." |
| processing | Purple gradient + spinner | — | "Processing..." |
| speaking | Teal gradient + teal ring | Teal bars | "Friday is speaking..." |
| error | Orange gradient | — | Error message |

---

## Configuration

### ElevenLabs
- **API key:** `sk_566222fca404ef9fec606ea7c952bb0875d38e81cb8e80c0`
- **Voice ID:** `RABOvaPec1ymXz02oDQi`
- **Fallback voice (402):** `cgSgspJ2msm6clMCkdW9` (Jessica)

> [!CAUTION]
> On the ElevenLabs Free Tier, custom library voices return 402. The app auto-falls back to a premade voice (session-cached, not retried per-message).

### LM Studio
- **Endpoint:** `http://127.0.0.1:1234`
- **Backend proxy:** `http://localhost:3001`
- **Model:** Qwen 2.5 Coder 7B (or any OpenAI-compatible model loaded in LM Studio)

### Language (STT)
Configured via Settings panel. Maps to BCP-47 tags:
- Hindi → `hi-IN`
- Marathi → `mr-IN`
- English (India) → `en-IN` (default fallback)

---

## Dev / Start Commands

```powershell
# Dev mode (backend + Vite HMR, concurrent)
cd miya-app
npm run dev

# Or use the batch file (opens both in one window)
start.bat

# Production build
npm run build

# Type check only
npx tsc --noEmit
```

> [!NOTE]
> LM Studio must be running and a model loaded before starting the backend.  
> LM Studio → Local Server → Start Server on port 1234.

---

## Bug Fixes Applied (Full History)

| Error | Root Cause | Fix |
|---|---|---|
| `currentTarget.isInteractive is not a function` | pixi-live2d-display v6 + Pixi v7 EventBoundary mismatch | `Object.prototype.isInteractive` polyfill + EventSystem decoupled |
| `Cannot read properties of null (reading 'isConnected')` | `events.domElement = null` on active EventSystem | `removeEvents()` + features disable + stub methods |
| React Hook order warning | `useRef` placed after `useEffect` in useSpeechSynthesis | Reordered hooks statically |
| ElevenLabs 402 on every message | Library voice restricted on Free Tier | Session-cached fallback to Jessica |
| `blob:... ERR_FILE_NOT_FOUND` | Immediate `revokeObjectURL` while decoder reads | 15s deferred `safeRevoke()` |
| PixiJS Deprecation Warning spam | pixi-live2d-display accesses `plugins.interaction` | `PIXI.utils.deprecation` silenced |
| Voice recognition stops after 1 sentence | `continuous = false`, `autoStop = true` | Full rewrite with `continuous = true` + silence debounce |
| Echo feedback loop | Mic active during TTS playback | `isSpeakingLiveRef` guard + `pauseListening()` on TTS start |
| TS build errors on `SpeechRecognition` global | Web Speech API not in TS DOM lib | Self-contained interface declarations in `useSpeechRecognition.ts` |

---

## Naming Convention

The character is called **Friday** everywhere user-visible.  
Internal code identifiers (`useMiyaStore`, `useMiyaChat`, `/live2d/miya/`) are intentionally left unchanged to avoid breaking imports.

