/**
 * useSpeechRecognition Hook — Hands-Free Continuous Voice Input
 *
 * Features:
 * - Continuous recognition with auto-restart on unexpected disconnects
 * - Configurable silence debounce (default 1000ms) for sentence finalization
 * - Accumulates partial results; never sends interim to AI
 * - Prevents duplicate submissions
 * - Pauses during TTS playback to avoid feedback loops
 * - Clean TypeScript declarations for webkit-prefixed API
 */

import { useState, useCallback, useRef, useEffect } from 'react';

// ── TypeScript declarations for browser-prefixed Web Speech API ───────────────
// Web Speech API types are not fully standardised in TypeScript's DOM lib,
// so we declare everything we need here to stay self-contained.

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((this: ISpeechRecognition, ev: Event) => void) | null;
  onend: ((this: ISpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: ISpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((this: ISpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null;
  onspeechstart: ((this: ISpeechRecognition, ev: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface ISpeechRecognitionConstructor {
  new(): ISpeechRecognition;
}

declare global {
  interface Window {
    SpeechRecognition: ISpeechRecognitionConstructor;
    webkitSpeechRecognition: ISpeechRecognitionConstructor;
  }
}

type RecognitionInstance = ISpeechRecognition;

function getSpeechRecognitionClass(): ISpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionClass() !== null;
}

// ── Conversation state machine ────────────────────────────────────────────────
export type VoiceConversationState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'error'
  | 'stopped';

// ── Hook options ──────────────────────────────────────────────────────────────
interface UseSpeechRecognitionOptions {
  /** BCP-47 language tag. Default: 'hi-IN' */
  lang?: string;
  /** Called once per finalized sentence. Never called with interim text. */
  onFinalTranscript?: (text: string) => void;
  /** Silence window (ms) after last speech event before sentence is finalized. Default: 1000 */
  silenceDebounceMs?: number;
  /** When true, recognition stops itself after the first final result */
  autoStop?: boolean;
  /** Set to true while TTS is playing — recognition is paused to prevent echo */
  isSpeakingRef?: React.RefObject<boolean>;
}

// ── Hook return type ──────────────────────────────────────────────────────────
interface UseSpeechRecognitionReturn {
  isListening: boolean;
  isSupported: boolean;
  transcript: string;
  interimTranscript: string;
  error: string | null;
  conversationState: VoiceConversationState;
  listeningLanguage: string;
  /** Activate voice conversation mode (continuous) */
  startListening: () => void;
  /** Deactivate voice conversation mode entirely */
  stopListening: () => void;
  /** Temporarily pause recognition (e.g. while TTS plays) */
  pauseListening: () => void;
  /** Resume after a pause — only if voice mode is still active */
  resumeListening: () => void;
  resetTranscript: () => void;
}

export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions = {}
): UseSpeechRecognitionReturn {
  const {
    lang = 'hi-IN',
    onFinalTranscript,
    silenceDebounceMs = 1000,
    autoStop = false,
    isSpeakingRef,
  } = options;

  // ── State ─────────────────────────────────────────────────────────────────
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [conversationState, setConversationState] = useState<VoiceConversationState>('idle');

  // ── Refs (never trigger re-renders) ──────────────────────────────────────
  const recognitionRef = useRef<RecognitionInstance | null>(null);
  /** True while user has voice mode active (not just one sentence) */
  const voiceModeActiveRef = useRef(false);
  /** True while recognition instance is running (started, not ended) */
  const recognitionRunningRef = useRef(false);
  /** True while deliberately paused (TTS playing) */
  const pausedRef = useRef(false);
  /** Accumulates all final segments within one conversation turn */
  const accumulatedTextRef = useRef('');
  /** Timer for silence-based sentence finalization */
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Prevents the same accumulated text from being submitted twice */
  const lastSubmittedRef = useRef('');
  const isSupported = isSpeechRecognitionSupported();

  // ── Silence timer helpers ──────────────────────────────────────────────────
  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const scheduleSilenceFinalization = useCallback(() => {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(() => {
      const text = accumulatedTextRef.current.trim();
      if (text && text !== lastSubmittedRef.current) {
        console.log('[VOICE] Silence detected — finalizing transcript:', text);
        lastSubmittedRef.current = text;
        accumulatedTextRef.current = '';
        setTranscript(text);
        setInterimTranscript('');
        setConversationState('processing');
        onFinalTranscript?.(text);

        if (autoStop) {
          voiceModeActiveRef.current = false;
          setIsListening(false);
          setConversationState('stopped');
        }
      }
    }, silenceDebounceMs);
  }, [clearSilenceTimer, silenceDebounceMs, onFinalTranscript, autoStop]);

  // ── Build / configure a recognition instance ──────────────────────────────
  const createRecognition = useCallback((): RecognitionInstance | null => {
    const API = getSpeechRecognitionClass();
    if (!API) return null;

    const r = new API();
    r.continuous = true;
    r.interimResults = true;
    r.lang = lang;
    r.maxAlternatives = 1;

    r.onstart = () => {
      console.log('[VOICE] Recognition started — lang:', lang);
      recognitionRunningRef.current = true;
      setIsListening(true);
      setConversationState('listening');
    };

    r.onspeechstart = () => {
      console.log('[VOICE] Speech detected');
      setConversationState('listening');
    };

    r.onresult = (event: SpeechRecognitionEvent): void => {
      // If TTS is playing, discard all results to prevent echo loop
      if (isSpeakingRef?.current || pausedRef.current) {
        console.log('[VOICE] Discarding result — TTS is active');
        return;
      }

      let interimPart = '';
      let finalPart = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (result.isFinal) {
          finalPart += text;
        } else {
          interimPart += text;
        }
      }

      if (finalPart) {
        console.log('[VOICE] Final transcription segment:', finalPart.trim());
        accumulatedTextRef.current = (accumulatedTextRef.current + ' ' + finalPart).trim();
        setInterimTranscript('');
        // Reset silence timer — wait to see if more speech follows
        scheduleSilenceFinalization();
      }

      if (interimPart) {
        const display = (accumulatedTextRef.current + ' ' + interimPart).trim();
        console.log('[VOICE] Interim transcription:', display);
        setInterimTranscript(display);
        // Reset silence timer on every interim too
        scheduleSilenceFinalization();
      }
    };

    r.onerror = (event: SpeechRecognitionErrorEvent) => {
      recognitionRunningRef.current = false;
      clearSilenceTimer();

      // 'no-speech' and 'aborted' are expected; don't surface as fatal errors
      if (event.error === 'no-speech') {
        console.log('[VOICE] No speech detected — restarting if voice mode active');
        // Auto-restart in continuous mode
        if (voiceModeActiveRef.current && !pausedRef.current) {
          setTimeout(() => startRecognitionInstance(), 300);
        }
        return;
      }

      if (event.error === 'aborted') return; // User-initiated — ignore

      const msg =
        event.error === 'not-allowed' ? 'Microphone permission denied. Please allow microphone access and try again.' :
        event.error === 'audio-capture' ? 'No microphone found. Please connect a microphone and try again.' :
        event.error === 'network' ? 'Speech recognition network error. Check your internet connection.' :
        event.error === 'service-not-allowed' ? 'Speech service not allowed. Please check browser settings.' :
        `Speech error: ${event.error}`;

      console.error('[VOICE] Recognition error:', msg);
      setError(msg);
      setConversationState('error');
      setIsListening(false);
      voiceModeActiveRef.current = false;
    };

    r.onend = () => {
      console.log('[VOICE] Recognition session ended');
      recognitionRunningRef.current = false;

      // If voice mode is still active and not paused — restart automatically
      if (voiceModeActiveRef.current && !pausedRef.current) {
        console.log('[VOICE] Auto-restarting recognition (unexpected disconnect)');
        setTimeout(() => startRecognitionInstance(), 200);
      } else {
        setIsListening(false);
        if (!pausedRef.current) {
          setConversationState(voiceModeActiveRef.current ? 'listening' : 'stopped');
        }
      }
    };

    return r;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, isSpeakingRef, scheduleSilenceFinalization, clearSilenceTimer]);

  // ── Start a single recognition session ────────────────────────────────────
  const startRecognitionInstance = useCallback(() => {
    if (recognitionRunningRef.current) return; // Already running
    if (!voiceModeActiveRef.current) return;   // Voice mode was stopped
    if (pausedRef.current) return;             // Deliberately paused

    const r = createRecognition();
    if (!r) return;

    recognitionRef.current = r;
    try {
      r.start();
    } catch {
      // 'already started' — ignore
    }
  }, [createRecognition]);

  // ── Public API ─────────────────────────────────────────────────────────────

  const startListening = useCallback(() => {
    if (!isSupported) {
      setError('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      setConversationState('error');
      return;
    }

    console.log('[VOICE] Conversation activated');
    setError(null);
    accumulatedTextRef.current = '';
    lastSubmittedRef.current = '';
    pausedRef.current = false;
    voiceModeActiveRef.current = true;

    startRecognitionInstance();
  }, [isSupported, startRecognitionInstance]);

  const stopListening = useCallback(() => {
    console.log('[VOICE] Conversation stopped by user');
    voiceModeActiveRef.current = false;
    pausedRef.current = false;
    clearSilenceTimer();
    accumulatedTextRef.current = '';

    if (recognitionRef.current && recognitionRunningRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }

    recognitionRunningRef.current = false;
    setIsListening(false);
    setInterimTranscript('');
    setConversationState('stopped');
  }, [clearSilenceTimer]);

  const pauseListening = useCallback(() => {
    if (!voiceModeActiveRef.current) return;
    console.log('[VOICE] Recognition paused (TTS playing)');
    pausedRef.current = true;
    clearSilenceTimer();
    setInterimTranscript('');

    if (recognitionRef.current && recognitionRunningRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
  }, [clearSilenceTimer]);

  const resumeListening = useCallback(() => {
    if (!voiceModeActiveRef.current) return; // Don't resume if user stopped
    console.log('[VOICE] Recognition resumed after TTS');
    pausedRef.current = false;
    accumulatedTextRef.current = '';
    lastSubmittedRef.current = '';
    setConversationState('listening');
    // Small delay so audio teardown is fully complete before mic opens
    setTimeout(() => startRecognitionInstance(), 400);
  }, [startRecognitionInstance]);

  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
    setError(null);
    accumulatedTextRef.current = '';
    lastSubmittedRef.current = '';
  }, []);

  // ── Cleanup on unmount ─────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      voiceModeActiveRef.current = false;
      clearSilenceTimer();
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
    };
  }, [clearSilenceTimer]);

  return {
    isListening,
    isSupported,
    transcript,
    interimTranscript,
    error,
    conversationState,
    listeningLanguage: lang,
    startListening,
    stopListening,
    pauseListening,
    resumeListening,
    resetTranscript,
  };
}
