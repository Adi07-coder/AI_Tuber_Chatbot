/**
 * useSpeechSynthesis Hook
 * Provides text-to-speech functionality with lip sync integration.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { TTSConfig } from '../types/speech';
import {
  isTTSSupported,
  getAvailableVoices,
  speakWithSmartFallback,
  getDefaultTTSConfig,
} from '../services/speechService';

interface UseSpeechSynthesisOptions {
  config?: Partial<TTSConfig>;
  onSpeakStart?: () => void;
  onSpeakEnd?: () => void;
  onWordBoundary?: (charIndex: number, charLength: number) => void;
  onVoiceNotification?: (msg: string) => void;
}

interface UseSpeechSynthesisReturn {
  isSpeaking: boolean;
  isSupported: boolean;
  voices: SpeechSynthesisVoice[];
  config: TTSConfig;
  currentVoiceType: 'online' | 'offline';
  voiceNotification: string | null;
  speak: (text: string) => Promise<void>;
  cancel: () => void;
  updateConfig: (update: Partial<TTSConfig>) => void;
}

export function useSpeechSynthesis(
  options: UseSpeechSynthesisOptions = {}
): UseSpeechSynthesisReturn {
  const { onSpeakStart, onSpeakEnd, onWordBoundary, onVoiceNotification } = options;

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [currentVoiceType, setCurrentVoiceType] = useState<'online' | 'offline'>('online');
  const [voiceNotification, setVoiceNotification] = useState<string | null>(null);
  const [config, setConfig] = useState<TTSConfig>(() => ({
    ...getDefaultTTSConfig(),
    ...options.config,
  }));
  const cancelRef = useRef<(() => void) | null>(null);

  const isSupported = isTTSSupported();

  const handleVoiceStatus = useCallback((msg: string) => {
    setVoiceNotification(msg);
    onVoiceNotification?.(msg);
    // Auto-clear notification after 4 seconds
    setTimeout(() => {
      setVoiceNotification((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, [onVoiceNotification]);

  // Keep config synchronized when options.config changes
  useEffect(() => {
    if (options.config) {
      setConfig((prev) => ({ ...prev, ...options.config }));
    }
  }, [
    options.config?.selectedProfile,
    options.config?.provider,
    options.config?.voiceMode,
    options.config?.elevenLabsApiKey,
    options.config?.elevenLabsVoiceId,
    options.config?.rate,
    options.config?.pitch,
    options.config?.volume,
  ]);

  // Load voices
  useEffect(() => {
    if (!isSupported) return;

    const loadVoices = () => {
      const available = getAvailableVoices();
      if (available.length > 0) {
        setVoices(available);
      }
    };

    loadVoices();
    speechSynthesis.addEventListener('voiceschanged', loadVoices);

    return () => {
      speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [isSupported]);

  const speak = useCallback(
    async (text: string) => {
      if (!text.trim()) return;

      // Cancel any current speech first to avoid overlap
      cancelRef.current?.();
      setIsSpeaking(true);

      try {
        const result = await speakWithSmartFallback(
          text,
          config,
          () => onSpeakStart?.(),
          () => {
            setIsSpeaking(false);
            onSpeakEnd?.();
          },
          onWordBoundary,
          handleVoiceStatus
        );

        setCurrentVoiceType(result.voiceUsed);
        cancelRef.current = result.cancel;
      } catch (error) {
        console.error('[TTS] Error in smart speech fallback:', error);
        setIsSpeaking(false);
        onSpeakEnd?.();
      }
    },
    [config, onSpeakStart, onSpeakEnd, onWordBoundary, handleVoiceStatus]
  );

  const cancel = useCallback(() => {
    cancelRef.current?.();
    setIsSpeaking(false);
    onSpeakEnd?.();
  }, [onSpeakEnd]);

  const updateConfig = useCallback((update: Partial<TTSConfig>) => {
    setConfig(prev => ({ ...prev, ...update }));
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelRef.current?.();
      if (isSupported) {
        speechSynthesis.cancel();
      }
    };
  }, [isSupported]);

  return {
    isSpeaking,
    isSupported,
    voices,
    config,
    currentVoiceType,
    voiceNotification,
    speak,
    cancel,
    updateConfig,
  };
}
