/**
 * useVoiceConversation Hook — Hands-Free Conversation State Machine
 *
 * State machine:
 *   idle → listening → processing → speaking → listening → ...
 *   (any state) → stopped  (user clicks Stop)
 *   (any state) → error    (mic permission denied, etc.)
 *
 * Key design decisions:
 * - isSpeakingRef is a synchronous ref so the STT onresult handler can
 *   check it without waiting for a React state update.
 * - pauseListening() is called the moment TTS starts; resumeListening()
 *   is called only after audio fully ends (onSpeakEnd).
 * - Guard `processingRef` prevents double-submission when two final
 *   segments arrive back-to-back.
 */

import { useState, useCallback, useRef } from 'react';
import { useSpeechRecognition, type VoiceConversationState } from './useSpeechRecognition';
import { useSpeechSynthesis } from './useSpeechSynthesis';
import type { TTSConfig } from '../types/speech';

interface UseVoiceConversationOptions {
  /** Called with the user's finalized spoken text to send to the AI pipeline */
  onUserMessage: (text: string) => Promise<string | void>;
  /** TTS provider config passed through to useSpeechSynthesis */
  ttsConfig?: Partial<TTSConfig>;
  /** BCP-47 language tag for STT. Default: 'hi-IN' */
  lang?: string;
  /** Whether TTS audio output is muted */
  isMuted?: boolean;
  /** Silence debounce ms before submitting a finalized sentence */
  silenceDebounceMs?: number;
  /** Notified when online/offline voice switches automatically */
  onVoiceNotification?: (msg: string) => void;
}

interface UseVoiceConversationReturn {
  /** True while the conversation loop is active (not idle/stopped) */
  isConversationActive: boolean;
  /** Current state of the conversation state machine */
  conversationState: VoiceConversationState;
  /** True while TTS audio is playing */
  isSpeaking: boolean;
  /** True while STT is actively listening */
  isListening: boolean;
  /** Live interim transcript text shown to user */
  interimTranscript: string;
  /** Whether STT is supported in this browser */
  isSTTSupported: boolean;
  /** Whether TTS is supported */
  isTTSSupported: boolean;
  /** Current voice type used for speech */
  currentVoiceType: 'online' | 'offline';
  /** Voice switch notification message */
  voiceNotification: string | null;
  /** Error message, if any */
  error: string | null;
  /** Start the hands-free conversation loop */
  startConversation: () => void;
  /** Stop the conversation loop entirely */
  stopConversation: () => void;
  /** Cancel current TTS playback */
  cancelSpeech: () => void;
  /** Expose speak() for typed-chat TTS (outside voice conversation) */
  speak: (text: string) => Promise<void>;
  /** Update TTS config dynamically */
  updateTTSConfig: (update: Partial<TTSConfig>) => void;
}

export function useVoiceConversation({
  onUserMessage,
  ttsConfig,
  lang = 'hi-IN',
  isMuted = false,
  silenceDebounceMs = 1000,
  onVoiceNotification,
}: UseVoiceConversationOptions): UseVoiceConversationReturn {

  const [isConversationActive, setIsConversationActive] = useState(false);
  const [externalError, setExternalError] = useState<string | null>(null);

  /**
   * Synchronous ref: true while TTS audio is playing.
   * Used by the STT hook's onresult handler (closure) to discard echo.
   */
  const isSpeakingLiveRef = useRef<boolean>(false);

  /**
   * Prevents double-submission if two final segments arrive close together.
   */
  const processingRef = useRef(false);

  /**
   * Track if conversation is active without triggering re-renders.
   */
  const conversationActiveRef = useRef(false);

  // ── Forward refs so callbacks below can be stable ─────────────────────────
  // (we assign these after the hooks are created)
  const pauseListeningRef = useRef<() => void>(() => {});
  const resumeListeningRef = useRef<() => void>(() => {});
  const stopListeningRef = useRef<() => void>(() => {});

  // ── TTS hook ──────────────────────────────────────────────────────────────
  const {
    isSpeaking,
    isSupported: isTTSSupported,
    speak,
    cancel: cancelSpeech,
    updateConfig: updateTTSConfig,
    currentVoiceType,
    voiceNotification,
  } = useSpeechSynthesis({
    config: ttsConfig,
    onVoiceNotification,
    onSpeakStart: () => {
      isSpeakingLiveRef.current = true;
      console.log('[TTS] Audio playback started — pausing STT');
      pauseListeningRef.current();
    },
    onSpeakEnd: () => {
      isSpeakingLiveRef.current = false;
      processingRef.current = false;
      console.log('[TTS] Audio playback completed');

      // Only resume if conversation is still active
      if (conversationActiveRef.current) {
        console.log('[VOICE] Recognition resumed after TTS');
        resumeListeningRef.current();
      }
    },
  });

  // ── Handler called by STT when a full sentence is finalized ───────────────
  const handleFinalTranscript = useCallback(
    async (text: string) => {
      if (processingRef.current) {
        console.log('[VOICE] Already processing — ignoring duplicate:', text);
        return;
      }

      processingRef.current = true;
      console.log('[VOICE] Submitting user message:', text);

      try {
        console.log('[AI] Generating response...');
        const response = await onUserMessage(text);

        if (!isMuted && response && conversationActiveRef.current) {
          console.log('[TTS] Starting speech for AI response');
          // speak() triggers onSpeakStart → pause mic; onSpeakEnd → resume mic
          await speak(response as string);
        } else {
          // No TTS — reset processing flag immediately so mic can resume
          processingRef.current = false;
          if (conversationActiveRef.current) {
            resumeListeningRef.current();
          }
        }
      } catch (err) {
        console.error('[VOICE] Error processing message:', err);
        processingRef.current = false;
        if (conversationActiveRef.current) {
          resumeListeningRef.current();
        }
      }
    },
    [onUserMessage, isMuted, speak]
  );

  // ── STT hook ──────────────────────────────────────────────────────────────
  const {
    isListening,
    isSupported: isSTTSupported,
    interimTranscript,
    error: sttError,
    conversationState,
    startListening,
    stopListening,
    pauseListening,
    resumeListening,
  } = useSpeechRecognition({
    lang,
    silenceDebounceMs,
    autoStop: false,
    isSpeakingRef: isSpeakingLiveRef,
    onFinalTranscript: handleFinalTranscript,
  });

  // Assign the stable refs so TTS callbacks can call these without stale closures
  pauseListeningRef.current = pauseListening;
  resumeListeningRef.current = resumeListening;
  stopListeningRef.current = stopListening;

  // ── Public API ─────────────────────────────────────────────────────────────
  const startConversation = useCallback(() => {
    if (conversationActiveRef.current) return;
    console.log('[VOICE] Conversation activated');
    setExternalError(null);
    conversationActiveRef.current = true;
    setIsConversationActive(true);
    processingRef.current = false;
    isSpeakingLiveRef.current = false;
    // Cancel any ongoing TTS before starting mic
    cancelSpeech();
    startListening();
  }, [startListening, cancelSpeech]);

  const stopConversation = useCallback(() => {
    console.log('[VOICE] Conversation stopped by user');
    conversationActiveRef.current = false;
    setIsConversationActive(false);
    processingRef.current = false;
    isSpeakingLiveRef.current = false;
    cancelSpeech();
    stopListening();
  }, [stopListening, cancelSpeech]);

  const error = externalError || sttError;

  return {
    isConversationActive,
    conversationState,
    isSpeaking,
    isListening,
    interimTranscript,
    isSTTSupported,
    isTTSSupported,
    currentVoiceType,
    voiceNotification,
    error,
    startConversation,
    stopConversation,
    cancelSpeech,
    speak,
    updateTTSConfig,
  };
}
