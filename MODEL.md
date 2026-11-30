# MODEL.md — Friday AI VTuber: Complete Model & Interaction Reference

> **Last Updated:** 2026-11-30  
> **Project:** Friday AI VTuber Chatbot  
> **Repository:** [AI_Tuber_Chatbot](https://github.com/Adi07-coder/AI_Tuber_Chatbot)  
> **Stack:** React 18 · Vite · TypeScript · Zustand · PixiJS · Live2D Cubism 4 · LM Studio · ElevenLabs

---

## Table of Contents

1. [AI Language Model (LLM)](#1-ai-language-model-llm)
2. [Emotion Detection Model](#2-emotion-detection-model)
3. [Mood & Personality Model](#3-mood--personality-model)
4. [Live2D Avatar Model](#4-live2d-avatar-model)
5. [Voice Models](#5-voice-models)
6. [Relationship Model](#6-relationship-model)
7. [Memory Model](#7-memory-model)
8. [Action & Gesture System](#8-action--gesture-system)
9. [Animation Priority System](#9-animation-priority-system)
10. [Interactive Events & User Triggers](#10-interactive-events--user-triggers)
11. [Data Persistence Model](#11-data-persistence-model)
12. [System Architecture Flow](#12-system-architecture-flow)

---

## 1. AI Language Model (LLM)

### Model Identity
| Property | Value |
|---|---|
| **Model Name** | `qwen2.5-coder-7b-instruct` |
| **Provider** | LM Studio (local) |
| **Format** | GGUF (quantized Q4_K_M) |
| **Model Size** | 4.68 GB |
| **Model Path** | `C:\Users\Aditya\Downloads\NLP\llm model\` |

### API Configuration
| Property | Value |
|---|---|
| **Primary Endpoint** | `http://127.0.0.1:1234` (LM Studio) |
| **Backend Proxy** | `http://127.0.0.1:3001/api/chat` |
| **Protocol** | OpenAI-compatible REST (chat/completions) |
| **Streaming** | Server-Sent Events (SSE), `stream: true` |
| **Context Window** | Last 20 messages sent per request |
| **Default Temperature** | `0.8` |
| **Default Max Tokens** | `1024` (configurable, `300` per request) |
| **Top-P** | `0.9` |

### Request Resolution Chain (Fallback Order)
```
1. Backend Proxy  → http://127.0.0.1:3001/api/chat       (primary, with logging)
2. LM Studio      → http://127.0.0.1:1234/v1/chat/completions (OpenAI-compat)
3. Ollama         → endpoint/api/chat                      (if non-LM Studio URL)
4. Fallback LM    → http://127.0.0.1:1234 (auto-retry)
5. Mood Fallback  → Hard-coded mood-specific in-character error messages
```

### System Prompt Structure
The system prompt is dynamically built per-request from `buildSystemPrompt()`:

| Section | Content |
|---|---|
| **Core Identity** | Name: Friday (फ्राइडे), age dynamically set by intelligence trait (19–23), Indian origin (Mumbai), interests in anime, tech, music, cooking, literature |
| **Emotional State** | Current mood instruction (1 of 8 moods, see §3) |
| **Language Directive** | Hinglish / Marathi / Mixed — Roman script, WhatsApp-style texting |
| **Relationship Context** | Tier-based behavior (stranger → soulmate), affection level 0–100 |
| **Personality Weights** | Cheerfulness, Shyness, Playfulness, Intelligence, Caring, Possessiveness (each 0–100) |
| **Memory Injection** | Top 15 memories by importance score |
| **Jealousy Rules** | Hard-trigger if other girl mentioned; passive-aggressive cold replies |
| **Communication Rules** | 2–3 sentences max, ≤1 emoji, no foreign languages, no breaking character |

### Supported Endpoints Auto-Detection
The service automatically detects endpoint type:
- Port `:1234` or `:3001` → OpenAI-compatible
- Path contains `/v1` → OpenAI-compatible
- Anything else → Ollama native protocol

---

## 2. Emotion Detection Model

**Source:** `src/utils/emotionDetector.ts`

The emotion system uses **two-layer classification**:

### Layer 1: Smart Contextual Pattern Matching (Priority Order)

| Priority | Category | Mood Triggered | Action | Confidence |
|---|---|---|---|---|
| 1 *(highest)* | Sadness / Distress / Illness | `chintit` (Worried) | `empathy` | 0.95 |
| 2 | Achievement / Celebration | `utsahit` (Excited) | `laugh` | 0.92 |
| 3 | Compliments / Romantic | `sharmili` (Shy) | `shy` | 0.92 |
| 4 | Jokes / Humor | `chanchal` (Playful) | `smile` | 0.90 |
| 5 | Gratitude | `pyaar` (Loving) | `smile` | 0.90 |
| 6 | Greetings | `khush` (Cheerful) | `wave` | 0.95 |
| 7 | Goodbyes | `shant` (Calm) | `wave` | 0.90 |
| 8 | Questions | `shant` (Calm) | `thinking` | 0.85 |
| 9 | Anger / Frustration | `chintit` (Worried) | `empathy` | 0.88 |
| 10 *(lowest)* | Keyword dictionary fallback | varies | varies | varies |

### Layer 2: Keyword Emotion Scoring (Fallback)

Weighted dictionary with 8 mood buckets. Weights control sensitivity:

| Mood | Weight | Sample Keywords (English/Hindi/Marathi) |
|---|---|---|
| `khush` | 1.0 | happy, great, awesome, badhiya, mast, वाह, झकास |
| `pyaar` | 1.2 | love, heart, miss, hug, dil, प्यार, mohabbat |
| `sharmili` | 1.2 | shy, blush, pretty, cute, सुंदर, sharmaana |
| `chintit` | **1.4** | sad, worry, tired, sick, cry, दुखी, परेशान |
| `utsahit` | 1.2 | excited, wow, win, party, उत्साह, अभिनंदन |
| `shant` | 0.9 | calm, peace, rain, music, sleep, सुकून |
| `chanchal` | 1.1 | play, joke, prank, dare, hehe, मस्ती |
| `ruthi` | **1.4** | angry, hate, boring, ignore, गुस्सा, नाराज |

> **Note:** `chintit` and `ruthi` are highest weight (1.4) — negative emotions prioritized to prevent inappropriate responses.

### Jealousy Detector

Separate `detectJealousy()` function scans for:
- Mentions of meeting/talking to another girl
- Comparisons ("better than you")
- Dating/romantic mentions with others
- Named Indian female names (common list)

Returns `{ isJealous: boolean, intensity: 0–1 }` — triggers immediate `ruthi` mood snap when detected.

### Language Support
All pattern matching works across **4 languages simultaneously**:
- English
- Hindi (Devanagari + Romanized/Hinglish)
- Marathi (Devanagari + Romanized)
- Mixed code-switching (Marathlish / Hinglish)

---

## 3. Mood & Personality Model

**Source:** `src/utils/moodConfig.ts`, `src/types/index.ts`

### 8 Core Moods (MoodType)

| ID | Hindi Name | English Label | Emoji | Color | Avatar Expression | Description |
|---|---|---|---|---|---|---|
| `khush` | खुश | Cheerful | 😊 | #FFD700 (Gold) | `happy` | Happy, energetic, playful |
| `pyaar` | प्यार | Loving | 💕 | #FF69B4 (HotPink) | `loving` | Romantic, affectionate, caring |
| `sharmili` | शरमीली | Shy | 😳 | #FFB6C1 (LightPink) | `shy` | Bashful, blushing, nervous |
| `chintit` | चिंतित | Worried | 😟 | #87CEEB (SkyBlue) | `worried` | Concerned, caring, protective |
| `utsahit` | उत्साहित | Excited | 🤩 | #FF6347 (Tomato) | `excited` | Thrilled, enthusiastic, hyper |
| `shant` | शांत | Calm | ☺️ | #98FB98 (PaleGreen) | `calm` | Peaceful, thoughtful, meditative |
| `chanchal` | चंचल | Playful | 😜 | #DDA0DD (Plum) | `playful` | Mischievous, teasing, fun |
| `ruthi` | रूठी | Pouty | 😤 | #FF8C00 (DarkOrange) | `pouty` | Sulking, upset, needs attention |

Each mood has a **background gradient** applied to the UI, an **avatar expression**, and **LLM instruction** that modifies Friday's reply style.

### Personality Traits Model

6 adjustable personality axes (0–100 scale):

| Trait | Default | Effect |
|---|---|---|
| `cheerfulness` | 75 | Upbeat language frequency |
| `shyness` | 60 | Bashfulness in replies, stammer frequency |
| `playfulness` | 70 | Teasing, joke frequency |
| `intelligence` | 80 | Insight depth; also sets apparent age (19 + intelligence/25) |
| `caring` | 85 | Nurturing responses, follow-up questions |
| `possessiveness` | 40 | Jealousy sensitivity |

### Time-Based Greeting System

Dynamic greetings based on current hour:

| Time | Greeting (Hindi) |
|---|---|
| 00:00 – 05:59 | "अरे, इतनी रात को जागे हो? 🌙" |
| 06:00 – 11:59 | "सुप्रभात जानू! 🌸 आज का दिन बहुत अच्छा होगा!" |
| 12:00 – 16:59 | "नमस्ते! 🌺 दोपहर कैसी जा रही है?" |
| 17:00 – 20:59 | "शुभ संध्या! 🌆 आज दिन कैसा रहा?" |
| 21:00 – 23:59 | "अरे, इतनी रात को? 🌙 जल्दी सो जाओ ना..." |

---

## 4. Live2D Avatar Model

**Source:** `src/services/live2dService.ts`, `src/services/expressionManager.ts`

### Model Asset Configuration

| Property | Value |
|---|---|
| **Model Name** | Ichika (Miya) |
| **Model Config** | `/live2d/miya/miya.model3.json` |
| **Framework** | Live2D Cubism 4 SDK |
| **Renderer** | PixiJS v7 + pixi-live2d-display (Cubism4 build) |
| **WebGL Mode** | WebGL2 (fallback: WebGL1) |
| **Raw Model Size** | 2048 × 2400 px (internal canvas) |
| **Render Mode** | Transparent background, anti-aliased, high-performance |

### Scaling & Framing

| Setting | Value | Purpose |
|---|---|---|
| Fit Scale X | `width × 0.92 / modelW` | Generous side margins for arm gestures |
| Fit Scale Y | `height × 0.96 / modelH` | Headroom above hair, clearance below hips |
| Anchor | `(0.5, 0.46)` | Upper-body optical centering |
| User Zoom Range | `0.5× – 1.8×` (step 0.1) | Manual zoom control |
| Size Presets | small=0.8×, medium=1.0×, large=1.25× | Settings panel size control |

### Motion Groups

All motion groups registered in the model:

| Group Name | Description | Trigger |
|---|---|---|
| `Idle` | Natural breathing, default posture | Auto-loop at startup |
| `Happy` | w-cute-glad, w-happy-glad body motions | `khush` mood |
| `HappyFace` | face_smile_* face motions | `khush` mood (simultaneous) |
| `Love` | w-adult-blushed, w-normal-blushed | `pyaar` mood |
| `LoveFace` | face_smile_04/07, face_ncsmile | `pyaar` mood (simultaneous) |
| `Shy` | w-cute-shy, w-animal-shy | `sharmili` mood |
| `ShyFace` | face_shy_* | `sharmili` mood (simultaneous) |
| `Worried` | w-adult-trouble, w-cool-posesad | `chintit` mood |
| `WorriedFace` | face_worry_*, face_trouble, face_sad | `chintit` mood (simultaneous) |
| `Excited` | w-cute-glad05/06, w-happy-piece/purpose | `utsahit` mood |
| `ExcitedFace` | face_sparkling_*, face_surprise | `utsahit` mood (simultaneous) |
| `Calm` | w-normal-default, w-adult-relief | `shant` mood |
| `CalmFace` | face_breath, face_closeeye, face_sleepy | `shant` mood (simultaneous) |
| `Playful` | w-cute-wink, w-cute-smug, w-cute-piece | `chanchal` mood |
| `PlayfulFace` | face_play_*, face_ncsparkling | `chanchal` mood (simultaneous) |
| `Angry` | w-cool-angry, w-cute-angry | `ruthi` mood |
| `AngryFace` | face_angry_*, face_hate | `ruthi` mood (simultaneous) |
| `Nod` | Head nod gesture | Affirmation actions |
| `ShakeHead` | Head shake gesture | Negation actions |
| `Think` | Thinking pose | Question/AI-processing state |
| `Greeting` | Wave/greeting gesture | Hello / goodbye actions |

### Expression-to-Mood Mapping

```
MoodType → AvatarExpression → Body Motion + Face Motion
──────────────────────────────────────────────────────
khush      → happy    → Happy     + HappyFace
pyaar      → loving   → Love      + LoveFace
sharmili   → shy      → Shy       + ShyFace
chintit    → worried  → Worried   + WorriedFace
utsahit    → excited  → Excited   + ExcitedFace
shant      → calm     → Calm      + CalmFace
chanchal   → playful  → Playful   + PlayfulFace
ruthi      → pouty    → Angry     + AngryFace
```

### Mouth & Lip-Sync Parameters

The service tries these Cubism parameter IDs in order:
1. `ParamMouthOpenY`
2. `PARAM_MOUTH_OPEN_Y`
3. `ParamMouthForm`

**Lip-sync modes:**
- **Audio-based:** Web Audio API `AnalyserNode` → real-time amplitude → mouth openness
- **Harmonic fallback:** `0.2 + 0.5 × |sin(t×1.6) × cos(t×0.8)|` for natural organic motion
- Smooth linear interpolation factor: **0.28** (per animation frame)

### Gaze & Eye Tracking

- Tracks mouse/pointer position with easing factor **0.08** per frame
- After **2.5 seconds** of no movement → gently drifts back to center
- Implemented via `model.focus(x, y)` using Live2D internal parameter

---

## 5. Voice Models

**Sources:** `src/services/speechService.ts`, `src/utils/voiceProfiles.ts`, `src/hooks/useSpeechRecognition.ts`

### ElevenLabs Online Voice Profiles

| Profile | Voice ID | Icon | Tagline | Offline Pitch | Offline Rate |
|---|---|---|---|---|---|
| **FRIDAY** *(default)* | `RABOvaPec1ymXz02oDQi` | ⚡ | Warm & expressive AI companion | 1.05 | 1.0 |
| **Jessica** | `cgSgspJ2msm6clMCkdW9` | 🌸 | Bright, youthful & energetic | 1.22 | 1.05 |
| **Rachel** | `21m00Tcm4TlvDq8ikWAM` | 🎙️ | Calm, mature & composed | 0.92 | 0.95 |

**ElevenLabs Model Used:** `eleven_multilingual_v2`

### Voice Mode Resolution

```
voiceMode setting
│
├── 'online' → Always use ElevenLabs (requires API key + network)
├── 'offline' → Always use Windows/Browser TTS
└── 'auto' (Smart Mode)
     ├── Online + API key present → ElevenLabs
     └── Offline or no network   → Windows Native TTS (fallback)
```

### Offline Voice Matching (Browser TTS)

Each profile prefers specific offline voice keywords (searched in installed system voices):

| Profile | Search Keywords | Fallback |
|---|---|---|
| FRIDAY | swara, hindi, heera, indian, female, natural | Hindi locale (`hi-*`) → any female voice |
| Jessica | zira, bright, youthful, female, english | Any female → first system voice |
| Rachel | mature, calm, heera, natural, female | Any female → first system voice |

### Speech Recognition (Voice Input)

| Property | Value |
|---|---|
| **API** | Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) |
| **Default Language** | `hi-IN` (Hindi India) |
| **Mode** | Continuous listening with auto-restart |
| **Silence Debounce** | 1500ms (configurable) |
| **TTS Echo Prevention** | Recognition paused while TTS is playing |
| **Auto-restart** | Yes — reconnects after unexpected disconnects |

#### Voice Recognition State Machine

```
idle → listening → processing → (AI response) → speaking → listening
         ↑                                             │
         └─────────── auto-restart after TTS ──────────┘
         
Error states: 'error', 'stopped'
```

---

## 6. Relationship Model

**Source:** `src/store/useMiyaStore.ts`, `src/utils/emotionDetector.ts`

### Relationship State

| Field | Type | Range | Default |
|---|---|---|---|
| `affection` | number | 0–100 | 30 |
| `trust` | number | 0–100 | 20 |
| `intimacy` | number | 0–100 | 10 |
| `tier` | RelationshipTier | — | `acquaintance` |
| `daysKnown` | number | 1+ | 1 |
| `totalMessages` | number | 0+ | 0 |
| `lastInteraction` | timestamp | — | now |

### Relationship Tiers

| Tier | Affection Range | Label (Hindi) | Color | LLM Behavior |
|---|---|---|---|---|
| `stranger` | 0–20 | अजनबी 🙂 | Silver | Friendly, curious, opening up |
| `acquaintance` | 21–40 | जान-पहचान 👋 | PaleGreen | Friendly, comfortable |
| `friend` | 41–60 | दोस्त 🤝 | SkyBlue | Good friends, casual |
| `closeFriend` | 61–75 | करीबी दोस्त 💗 | Plum | Warm, slight jealousy pang |
| `bestFriend` | 76–85 | सबसे अच्छी दोस्त 💖 | LightPink | Very warm, caring |
| `loveInterest` | 86–95 | प्यार 💕 | HotPink | Romantic, possessive, jealous |
| `soulmate` | 96–100 | सोलमेट 💞 | DeepPink | Deeply in love, highly jealous |

### Affection Delta Events

| Event | Affection Δ | Trust Δ |
|---|---|---|
| Normal positive message | +0.5 | +0.3 |
| Jealousy trigger (mentions other girl) | −2 × intensity | −1 × intensity |

---

## 7. Memory Model

**Source:** `src/store/useMiyaStore.ts`, `src/hooks/useMiyaChat.ts`

### Memory Structure

```typescript
interface Memory {
  id: string;             // unique: "mem-{timestamp}-{type}"
  type: 'fact' | 'preference' | 'event' | 'emotion' | 'joke';
  content: string;        // natural language description
  timestamp: number;      // Unix ms
  importance: number;     // 1–10 (higher = sent to LLM first)
}
```

### Auto-Extracted Memory Patterns

| Trigger Pattern | Type | Importance |
|---|---|---|
| "My name is / मेरा नाम / I'm / I am..." | `fact` | 9 |
| "I like / I love / पसंद / favourite..." | `preference` | 7 |
| "problem / sad / दुखी / stressed / tension..." | `event` | 6 |

### Memory Limits

| Limit | Value |
|---|---|
| Max stored memories | 100 (sliding window, oldest evicted) |
| Max sent to LLM per request | Top 15 by importance score |
| Duplicate prevention | Content substring match check |

---

## 8. Action & Gesture System

**Source:** `src/services/expressionManager.ts`, `src/hooks/useMiyaChat.ts`

### Available Actions

| Action ID | Motion Group | Triggered By |
|---|---|---|
| `wave` | `Greeting` | Greetings, goodbyes |
| `greeting` | `Greeting` | First message / hello |
| `smile` | `Happy` | Positive chat, gratitude |
| `laugh` | `Excited` | Celebrations, achievements |
| `headTilt` | `Playful` | Playful interaction |
| `thinking` | `Think` | Questions, AI is processing |
| `nod` | `Nod` | Affirmation |
| `shakeHead` | `ShakeHead` | Negation |
| `idle` | `Idle` | Default / fallback |
| `empathy` | `Worried` | Sadness, distress, anger responses |
| `shy` | `Shy` | Compliments, blushing |
| `piece` | `Playful` | Peace sign gesture |

### Action Lifecycle

1. User message received → `detectSmartReaction()` → sets `currentAction`
2. Action displayed for **4000ms** (auto-reset to `idle`)
3. AI response received → `detectSmartReaction(response)` → updates `currentAction`
4. Speaking → maintains contextual action during TTS playback
5. Done → returns to `idle`

### Context-Aware Speaking Posture

During AI speech, action is chosen by current mood:

| Mood During Speech | Action Applied |
|---|---|
| `chintit` or `ruthi` | `empathy` (never smile inappropriately) |
| `utsahit` | `laugh` |
| `sharmili` | `shy` |
| All others | `smile` |

---

## 9. Animation Priority System

**Source:** `src/services/live2dService.ts`

### Priority Levels (Highest → Lowest)

| Level | Name | Value | Description |
|---|---|---|---|
| 6 | `EMERGENCY` | 6 | Safety stops, immediate cancellation |
| 5 | `USER_MANUAL` | 5 | Wave, Smile, Laugh, Think, Tap (user gestures) |
| 4 | `SPEAKING` | 4 | Active voice playback, lip-sync |
| 3 | `CONTEXT_REACTION` | 3 | LLM/emotion-triggered reactions |
| 2 | `LISTENING_THINKING` | 2 | AI is processing, user speaking |
| 1 | `IDLE` | 1 | Natural breathing, default posture |

### Priority Rules

- A lower-priority action **cannot** interrupt a higher-priority action during its lock window
- Action locks expire automatically via the smooth animation ticker
- After `USER_MANUAL` or `CONTEXT_REACTION` lock expires → returns to `SPEAKING` or `IDLE`
- During `SPEAKING`: `pouty` and `worried` expressions are overridden to `happy` to prevent contradictory snaps

### Smooth Animation Ticker

Runs every animation frame (`requestAnimationFrame`) and handles:
1. **Gaze interpolation** — smooth lerp toward mouse cursor (factor 0.08)
2. **Gaze idle drift** — returns to center after 2.5s of inactivity
3. **Mouth damping** — smooth linear interpolation of mouth openness (factor 0.28)
4. **Harmonic speech** — `sin(t×1.6) × cos(t×0.8)` mouth undulation during talking
5. **Priority expiry** — releases action lock when timer expires

---

## 10. Interactive Events & User Triggers

### Chat Interaction Events

| User Action | System Response |
|---|---|
| Type message + Enter / Send | Emotion detection → mood update → LLM request → TTS → avatar reaction |
| Voice input (hold mic button) | Speech recognition → same pipeline as text |
| Stop generation button | `AbortController.abort()` → cancels streaming response |
| Click avatar / canvas | `handleTap(x, y)` → plays tap motion with USER_MANUAL priority |
| Mouse move over avatar | `lookAt(x, y)` → updates gaze target (smoothly interpolated) |
| Mouse leave canvas | `resetLookAt()` → gaze returns to center |

### Gesture Buttons (Manual Triggers)

Available via FloatingMenu or VoiceControls UI:

| Button | Action | Priority |
|---|---|---|
| Wave | `Greeting` motion | USER_MANUAL (5) |
| Smile | `Happy` motion | USER_MANUAL (5) |
| Laugh | `Excited` motion | USER_MANUAL (5) |
| Think | `Think` motion | USER_MANUAL (5) |
| Nod | `Nod` motion | USER_MANUAL (5) |

### Settings-Controlled Behaviors

| Setting | Type | Effect |
|---|---|---|
| `voiceEnabled` | boolean | Enables/disables TTS output |
| `voiceMode` | `auto/online/offline` | Voice provider selection |
| `selectedVoiceProfile` | `friday/jessica/rachel` | Changes voice identity |
| `ttsRate` | 0.5–2.0 | Speech rate multiplier |
| `ttsPitch` | 0.5–2.0 | Speech pitch multiplier |
| `ttsVolume` | 0.0–1.0 | Speech volume |
| `recognitionLang` | BCP-47 string | Speech recognition language |
| `temperature` | 0.0–1.0 | LLM creativity (default 0.8) |
| `maxTokens` | integer | LLM max response length (default 1024) |
| `avatarSize` | small/medium/large | Live2D model scale |
| `avatarVisible` | boolean | Show/hide avatar canvas |
| `particlesEnabled` | boolean | Background particle animation |
| `reducedMotion` | boolean | Reduces animation for accessibility |
| `enterToSend` | boolean | Enter key sends vs Shift+Enter |
| `silenceDebounceMs` | ms | Voice recognition silence window |
| `fontSize` | small/medium/large/xlarge | Chat text size |
| `chatDensity` | compact/normal/comfortable | Message spacing |

---

## 11. Data Persistence Model

### Zustand Store (Browser LocalStorage)

**Store Name:** `friday-store` (version 4)

Persisted slices:
- Last 100 `messages`
- `currentMood`
- Last 50 `moodHistory` entries
- Full `relationship` state
- Full `personality` traits
- All `memories` (up to 100)
- All `settings`

### IndexedDB (Chat History)

**Database:** `friday-chat-db` (version 1)

| Object Store | Key | Indexes |
|---|---|---|
| `conversations` | `id` | `createdAt`, `lastMessageAt`, `archived` |
| `messages` | `id` | `conversationId`, `createdAt`, `conversationId_createdAt` |

#### Conversation Operations

| Operation | Function |
|---|---|
| Create | `createConversation(id, title)` |
| List (active) | `getConversations()` → sorted by `lastMessageAt` desc |
| Load messages | `getConversationMessages(conversationId)` |
| Save message | `saveMessage(msg)` → auto-updates conversation preview |
| Update title | `updateConversation(id, patch)` |
| Delete | `deleteConversation(id)` → cascades to messages |
| Search | `searchConversations(query)` → title + preview match |
| Export | `exportAllData()` → JSON snapshot |
| Import | `importData(data)` → bulk restore |
| Auto-title | `generateTitle(firstMessage)` → 40-char word-boundary cut |

---

## 12. System Architecture Flow

```mermaid
flowchart TD
    A["User Input\n(Text or Voice)"] --> B["useMiyaChat Hook"]
    
    B --> C["detectJealousy()"]
    C -->|Jealous| D["Set ruthi mood\nSnap to cold replies"]
    C -->|Not Jealous| E["detectSmartReaction()"]
    E -->|confidence > 0.4| F["Set mood + action"]
    E -->|low confidence| G["detectEmotion()\nkeyword fallback"]
    
    B --> H["extractMemories()"]
    H --> I["Zustand Memory Store"]
    
    B --> J["sendMessageToOllama()"]
    J --> K["buildSystemPrompt()\nmood + personality + relationship + memories"]
    K --> L["Backend Proxy :3001\nor LM Studio :1234\nor Ollama"]
    L -->|streaming SSE| M["AI Response Chunks"]
    
    M --> N["detectSmartReaction(response)"]
    N --> O["Update avatar action\nduring speech"]
    
    M --> P["ElevenLabs TTS\nor Windows TTS"]
    P --> Q["attachAudioElement()"]
    Q --> R["startLipSync()\nAudio Analyser"]
    R --> S["Live2D Mouth Sync\nParamMouthOpenY"]
    
    F --> T["Live2DService\nsetExpression()"]
    T --> U["playRandomMotion(Body)\nplayRandomMotion(Face)"]
    U --> V["ActionPriority Guard"]
    V --> W["PixiJS Render Loop"]
    W --> X["Canvas Output\n(Avatar)"]
```

---

## Update Log

| Date | Change |
|---|---|
| 2026-11-30 | Initial `MODEL.md` created from full project audit |
| — | *Future updates to be logged here* |

---

> **Note on API Key Security:** The ElevenLabs API key is currently hardcoded in source files. It should be moved to a `.env` file (`VITE_ELEVENLABS_API_KEY`) and excluded from version control. See the README for instructions.
