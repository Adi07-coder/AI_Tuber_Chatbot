# Friday AI — Architecture & Developer Documentation
*Complete Voice Conversation, Centred Avatar, Smooth Animations & Vertical Sliding Navigation*
*Updated: 2026-11-18 — Full Friday AI VTuber Specification*

---

## 1. Executive Summary

**Friday AI** is an intelligent, persistent, real-time AI VTuber companion built with:
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS, Framer Motion, Zustand.
- **Backend / AI Engine:** Node.js Express SSE proxy with local LM Studio / Ollama (Qwen 2.5 Coder 7B Instruct GGUF).
- **Voice System:** Two-way hands-free speech recognition (Web Speech API) with automatic online (ElevenLabs) and offline (Web Speech Synthesis) voice fallback.
- **Avatar System:** Live2D Cubism 4 runtime with PixiJS v7, WebGL2, smooth gaze tracking, priority-based gesture coordination, and audio-driven lip synchronization.
- **Storage:** Local-first IndexedDB (`friday-chat-db`) for permanent conversation and message history, and localStorage for client settings.

---

## 2. Interface Architecture & 3-Column Arrangement

Friday uses a balanced, modern 3-column dashboard arrangement designed to showcase the avatar while providing full conversational capabilities:

```
┌─────────────────────────┬────────────────────────────────────────┬────────────────────────────────────────┐
│  LEFT (~19%)            │  CENTRE (~41%)                         │  RIGHT (~40%)                          │
│                         │                                        │                                        │
│  • Friday AI Brand      │  • Permanently Centred Friday Avatar   │  • Active Conversation Header          │
│  • Collapse Button      │  • Dynamic Ambient Mood Glow           │  • Timestamp & Message History         │
│  • + New Conversation   │  • Relationship Tier & Affection Badge │  • Real-time Voice Active Pill         │
│  • Search Filter        │  • Interactive Gesture Action Pills    │  • Multi-line Auto-Expanding Composer  │
│  • Grouped Chat History │    (Wave, Smile, Laugh, Think, Idle)   │  • Send & Voice Toggle Controls        │
│  • Affection & Memory   │  • Real-time Waveform Audio Visualizer │  • Markdown Code Highlighting          │
│  • Settings Dialog      │  • Hands-Free Voice Status Controls    │                                        │
└─────────────────────────┴────────────────────────────────────────┴────────────────────────────────────────┘
```

### Vertical Sliding Navigation Panel
1. **Desktop Animation:**
   - **Opening:** Slides smoothly upward from slightly below (`y: 32px -> 0px`) while fading in (`opacity: 0 -> 1`) with non-bouncing easing (`[0.16, 1, 0.3, 1]`, duration: 320ms).
   - **Closing:** Slides smoothly downward (`y: 0px -> 32px`) while fading out (`opacity: 1 -> 0`).
   - **Non-Intrusive Layout:** Positioned as an elegant glass panel over the left workspace so opening or closing the sidebar **never pushes, distorts, or unexpectedly repositions the centred avatar**.
   - **Interaction:** Dismissable via collapse button in the sidebar header, outside click on dashboard, or keyboard shortcuts (`Escape` to close, `Ctrl+B` / `Cmd+B` to toggle).
2. **Mobile Drawer:**
   - Functions as an intuitive vertical sliding bottom sheet drawer (`initial={{ y: '100%' }} animate={{ y: 0 }}`).
   - Features a pull-handle indicator and backdrop dismissal.

---

## 3. Smooth Avatar Actions & Natural Animations

Character movements are designed to feel alive, fluid, and natural:

### A. Silky Smooth Gaze & Eye Tracking
- Raw pointer coordinates are processed through a linear interpolation lerp loop (`currentFocus += (targetFocus - currentFocus) * 0.08`) running on `requestAnimationFrame`.
- When the mouse cursor leaves the canvas or becomes inactive for >2.5s, Friday's gaze gently drifts back to centre forward view.

### B. Natural Conversational Lip-Sync & Mouth Damping
- Speech mouth movements use harmonic sine wave oscillation (`0.2 + 0.5 * Math.abs(Math.sin(t * 1.6) * Math.cos(t * 0.8))`) rather than abrupt random jumps.
- Volume openness is damped with linear interpolation (`currentMouth += (targetMouth - currentMouth) * 0.28`), preventing jittery snaps.
- When speech finishes, mouth openness eases smoothly to 0 over 150ms before settling into an attentive resting smile.

### C. Action Priority System & Anti-Interruption Lock

To prevent conflicting actions or robotic snaps, animations follow an explicit 6-tier priority hierarchy:

```
[Level 6] EMERGENCY / SAFETY STOP
    └── Immediate stop; overrides all active locks.

[Level 5] USER MANUAL ACTIONS (Priority 3 Force in Live2D)
    └── Wave 👋, Smile 😊, Laugh 😆, Think 💭, Avatar Tap.
    └── Locks action for 2500ms; IDLE and CONTEXT triggers CANNOT interrupt user manual actions.

[Level 4] ACTIVE SPEAKING & LIP-SYNC
    └── Active speech synthesis and mouth movements.
    └── Random contextual triggers cannot break active speech.

[Level 3] CONTEXTUAL EMOTIONAL REACTIONS
    └── Automatic LLM sentiment responses (greetings, congratulations, gratitude).
    └── Locks for 1800ms; cannot override manual actions or speech.

[Level 2] LISTENING & THINKING
    └── Curious head tilt and listening posture while user speaks or LLM generates.

[Level 1] IDLE ANIMATIONS
    └── Natural breathing and gentle sway.
    └── Never interrupts any higher-tier action.
```

---

## 4. Automatic Online and Offline Voice Switching

Friday maintains uninterrupted speech capability through smart dual-engine fallback:

1. **Online Mode (ElevenLabs):**
   - High-fidelity voice synthesis with configured voice ID and API key.
2. **Offline Fallback Mode (Web Speech Synthesis):**
   - Built-in browser/OS voice engines.
   - Activates automatically on:
     - Network disconnection.
     - API authentication failure.
     - Rate-limit or quota exhaustion.
     - Request timeout (>8000ms).
     - Explicit user selection of offline mode in Settings.
3. **User Notifications:**
   - Displays gentle toast: `"Friday is using her offline voice."` when falling back.
   - Displays: `"Online voice is available again."` upon network/API recovery.

---

## 5. Contextual Intent & Emotion Mapping

| User Message / Context | Friday's Mood | Expression & Action | Motion Group |
|---|---|---|---|
| Greetings ("Hi", "Namaste", "Good morning") | `khush` (Cheerful) | Warm Greeting / Wave 👋 | `Greeting` |
| Gratitude ("Thank you", "Dhanyawad") | `pyaar` (Affectionate) | Sweet Smile 😊 | `Happy` / `HappyFace` |
| Worried / Sadness ("I'm stressed", "Sad") | `chintit` (Caring) | Empathetic Comfort 🤝 | `Worried` / `Calm` |
| Complex Questions ("Explain", "How does...") | `shant` (Calm) | Curious Thinking 💭 | `Think` |
| Celebrations / Wins ("I did it!", "Party") | `utsahit` (Excited) | Joyful Laugh 😆 | `Excited` / `ExcitedFace` |
| Goodbyes ("Bye", "Good night") | `shant` (Calm) | Polite Wave 👋 | `Greeting` |
| Tap / Click on Character | `khush` (Happy) | Heart Ripple + Smile 💖 | `Happy` |

---

## 6. Directory Structure & Key Components

```
miya-app/
├── src/
│   ├── components/
│   │   ├── layout/
│   │   │   └── AppLayout.tsx           # 3-column layout with vertical sliding sidebar
│   │   ├── sidebar/
│   │   │   └── ChatSidebar.tsx         # Date-grouped chat history with collapse button
│   │   ├── Live2DCanvas.tsx            # Centred WebGL canvas with lerp gaze & gestures
│   │   ├── FridayAvatar.tsx            # SVG fallback avatar with smooth morphing
│   │   ├── MiyaAvatar.tsx              # Base avatar implementation (aliased to FridayAvatar)
│   │   ├── ChatInterface.tsx           # Right-column conversation panel
│   │   ├── VoiceControls.tsx           # Hands-free mic & audio settings
│   │   ├── SubtitleOverlay.tsx         # Real-time subtitle display
│   │   ├── SettingsPanel.tsx           # Multi-category settings overlay
│   │   └── RelationshipPanel.tsx       # Affection, trust, intimacy & memory status
│   ├── hooks/
│   │   ├── useLive2D.ts                # Live2D lifecycle & priority action dispatch
│   │   ├── useVoiceConversation.ts     # Hands-free STT + TTS state machine
│   │   ├── useConversations.ts         # IndexedDB conversation management
│   │   ├── useMiyaChat.ts              # Friday chat pipeline (aliased to useFridayChat)
│   │   ├── useSpeechRecognition.ts     # Continuous Web Speech API STT
│   │   └── useSpeechSynthesis.ts       # Smart online/offline speech synthesis
│   ├── services/
│   │   ├── live2dService.ts            # PixiJS v7 Cubism 4 renderer & smooth ticker
│   │   ├── speechService.ts            # ElevenLabs + Web Speech synthesis router
│   │   ├── ollamaService.ts            # LLM API client for Friday
│   │   └── expressionManager.ts        # Motion group mapping & model config
│   ├── db/
│   │   └── chatDB.ts                   # IndexedDB schema (friday-chat-db)
│   ├── store/
│   │   ├── useMiyaStore.ts             # Global Zustand store (aliased to useFridayStore)
│   │   └── conversationStore.ts        # Conversation list store
│   └── types/
│       ├── index.ts                    # Core TypeScript definitions
│       └── live2d.ts                   # Live2D model interfaces
├── public/
│   └── live2d/miya/                    # Live2D Cubism model assets
├── dev.js                              # Concurrent Vite + Express dev launcher
└── backend-server.js                   # Node.js backend proxy for LM Studio
```

---

## 7. Verification & Build Integrity

- **TypeScript Compilation:** Passed with 0 errors (`tsc -b`).
- **Production Build:** Vite bundle built cleanly (`vite build` exit code 0).
- **Smooth Animations:** Non-interfering vertical sidebar transitions verified.
- **Complete Rebranding:** All user-facing labels, titles, logs, and notifications migrated cleanly to **Friday**.
