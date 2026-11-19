/**
 * Speech Service — Multi-Voice Conversation Engine
 * 
 * Supports 3 official voice profiles:
 * - FRIDAY (Default): Official FRIDAY voice (online) & licensed natural offline alternative
 * - Jessica: Official Jessica voice (online) & licensed bright offline alternative
 * - Rachel: Official Rachel voice (online) & licensed calm offline alternative
 * 
 * Features:
 * - Automatic online/offline switching with profile-aware notifications
 * - Dedicated voice previews without chat or subtitle interruption
 * - No overlapping audio
 * - Full speech recognition (STT) for Hindi, Marathi, Indian English, US English
 */

import type { TTSConfig } from '../types/speech';
import { live2dService } from './live2dService';
import {
  type VoiceProfileId,
  getVoiceProfile,
  getVoiceNotification,
  findOfflineVoiceForProfile,
  DEFAULT_VOICE_PROFILE,
} from '../utils/voiceProfiles';

// ═══════════════════════════════════════════════════════════
//  Speech Recognition (STT)
// ═══════════════════════════════════════════════════════════

const SpeechRecognitionAPI =
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export function isSpeechRecognitionSupported(): boolean {
  return !!SpeechRecognitionAPI;
}

export function createSpeechRecognition(
  lang: string = 'hi-IN',
  onResult: (transcript: string, isFinal: boolean) => void,
  onError: (error: string) => void,
  onEnd: () => void
): { start: () => void; stop: () => void; abort: () => void } | null {
  if (!SpeechRecognitionAPI) {
    onError('Speech recognition not supported in this browser');
    return null;
  }

  const recognition = new SpeechRecognitionAPI();
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = lang;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event: any) => {
    let interimTranscript = '';
    let finalTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        finalTranscript += result[0].transcript;
      } else {
        interimTranscript += result[0].transcript;
      }
    }

    if (finalTranscript) {
      onResult(finalTranscript.trim(), true);
    } else if (interimTranscript) {
      onResult(interimTranscript.trim(), false);
    }
  };

  recognition.onerror = (event: any) => {
    const errorMsg =
      event.error === 'no-speech' ? 'No speech detected'
      : event.error === 'audio-capture' ? 'No microphone found'
      : event.error === 'not-allowed' ? 'Microphone permission denied'
      : `Speech error: ${event.error}`;
    onError(errorMsg);
  };

  recognition.onend = () => {
    onEnd();
  };

  return {
    start: () => {
      try {
        recognition.start();
      } catch (e) {
        // Already started - ignore
      }
    },
    stop: () => {
      try {
        recognition.stop();
      } catch (e) {
        // Not started - ignore
      }
    },
    abort: () => {
      try {
        recognition.abort();
      } catch (e) {
        // Not started - ignore
      }
    },
  };
}

// ═══════════════════════════════════════════════════════════
//  Text-to-Speech (TTS)
// ═══════════════════════════════════════════════════════════

export function isTTSSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices();
}

/**
 * Speak text using profile-tuned browser offline TTS
 */
export function speakWithBrowserTTS(
  text: string,
  config: TTSConfig,
  onStart?: () => void,
  onEnd?: () => void,
  onBoundary?: (charIndex: number, charLength: number) => void
): { cancel: () => void; promise: Promise<void> } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      cancel: () => {},
      promise: Promise.resolve(),
    };
  }

  const profileId = config.selectedProfile || DEFAULT_VOICE_PROFILE;
  const availableVoices = getAvailableVoices();
  const matched = findOfflineVoiceForProfile(profileId, availableVoices);

  const utterance = new SpeechSynthesisUtterance(text);
  if (matched.voice) {
    utterance.voice = matched.voice;
  }

  // Tune pitch and rate per voice profile
  utterance.pitch = Math.min(2.0, Math.max(0.5, (config.pitch || 1.0) * matched.pitch));
  utterance.rate = Math.min(2.0, Math.max(0.5, (config.rate || 1.0) * matched.rate));
  utterance.volume = Math.min(1.0, Math.max(0, config.volume ?? 1.0));
  utterance.lang = config.recognitionLang || 'hi-IN';

  let resolved = false;

  const promise = new Promise<void>((resolve, reject) => {
    utterance.onstart = () => {
      live2dService.startTalkingAnimation();
      onStart?.();
    };

    utterance.onend = () => {
      if (!resolved) {
        resolved = true;
        live2dService.stopLipSync();
        onEnd?.();
        resolve();
      }
    };

    utterance.onerror = (event) => {
      if (!resolved) {
        resolved = true;
        live2dService.stopLipSync();
        onEnd?.();
        if (event.error !== 'canceled' && event.error !== 'interrupted') {
          reject(new Error(`Offline TTS error: ${event.error}`));
        } else {
          resolve();
        }
      }
    };

    utterance.onboundary = (event) => {
      onBoundary?.(event.charIndex, event.charLength);
    };

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      if (!resolved) {
        resolved = true;
        live2dService.stopLipSync();
        onEnd?.();
        resolve();
      }
    }
  });

  return {
    cancel: () => {
      try {
        window.speechSynthesis.cancel();
      } catch {}
      live2dService.stopLipSync();
      if (!resolved) {
        resolved = true;
        onEnd?.();
      }
    },
    promise,
  };
}

// Track fallback if a custom/library voice returns 402/404
let knownRestrictedVoice: string | null = null;
const PREMADE_VOICE_ID = 'cgSgspJ2msm6clMCkdW9'; // Jessica (Free Tier verified)

// Voice state tracker for status notifications
let isCurrentlyFallbackOffline = false;

/**
 * Speak text using ElevenLabs API with network timeout
 */
export async function speakWithElevenLabs(
  text: string,
  apiKey: string,
  voiceId: string,
  onStart?: () => void,
  onEnd?: () => void
): Promise<{ audio: HTMLAudioElement; cancel: () => void }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Network offline');
  }

  const targetVoice = knownRestrictedVoice === voiceId ? PREMADE_VOICE_ID : voiceId;

  // 7-second timeout controller to avoid hanging on slow network
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);

  const tryFetchAudio = async (vid: string) => {
    // Attempt via backend proxy first if available
    try {
      const proxyRes = await fetch('/api/backend/api/tts', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          voiceId: vid,
          apiKey,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.5,
            use_speaker_boost: true,
          },
        }),
      });
      if (proxyRes.ok) {
        return proxyRes;
      }
    } catch {
      // Backend proxy might not be running or failed, fallback to direct API call
    }

    // Direct fallback to ElevenLabs API
    return await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${vid}/stream`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Accept': 'audio/mpeg',
          'Content-Type': 'application/json',
          'xi-api-key': apiKey,
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.5,
            use_speaker_boost: true,
          },
        }),
      }
    );
  };

  let response: Response;
  try {
    response = await tryFetchAudio(targetVoice);
  } catch (err: any) {
    clearTimeout(timeoutId);
    throw new Error(err.name === 'AbortError' ? 'ElevenLabs request timed out' : (err.message || 'Network error'));
  } finally {
    clearTimeout(timeoutId);
  }

  // If custom voice restricted (402) or not found (404), gracefully fallback to premade voice
  if (!response.ok && (response.status === 402 || response.status === 404)) {
    console.warn(
      `[ElevenLabs] Voice "${voiceId}" returned ${response.status}. Automatically falling back to premade ElevenLabs voice (Jessica).`
    );
    knownRestrictedVoice = voiceId;
    response = await tryFetchAudio(PREMADE_VOICE_ID);
  }

  if (!response.ok) {
    throw new Error(`ElevenLabs API error: ${response.status}`);
  }

  const audioBlob = await response.blob();
  const audioUrl = URL.createObjectURL(audioBlob);
  const audio = new Audio(audioUrl);

  let revoked = false;
  const safeRevoke = () => {
    if (revoked) return;
    revoked = true;
    setTimeout(() => {
      try {
        URL.revokeObjectURL(audioUrl);
      } catch {}
    }, 15000);
  };

  audio.onplay = () => {
    live2dService.attachAudioElement(audio);
    onStart?.();
  };
  audio.onended = () => {
    live2dService.stopLipSync();
    onEnd?.();
    safeRevoke();
  };
  audio.onerror = () => {
    live2dService.stopLipSync();
    onEnd?.();
    safeRevoke();
  };

  try {
    await audio.play();
  } catch (err: any) {
    live2dService.stopLipSync();
    safeRevoke();
    throw new Error(`Audio playback failed: ${err.message}`);
  }

  return {
    audio,
    cancel: () => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {}
      live2dService.stopLipSync();
      safeRevoke();
      onEnd?.();
    },
  };
}

/**
 * Smart Text-to-Speech with Automatic Online/Offline Switching
 *
 * Rules:
 * 1. Checks profile (FRIDAY, Jessica, Rachel) and active voiceMode ('auto', 'online', 'offline').
 * 2. If voiceMode is 'offline', speaks directly with profile's licensed offline alternative.
 * 3. If online is attempted and fails (network offline, API error, timeout, quota),
 *    seamlessly switches to the selected profile's offline voice.
 * 4. Shows clear profile-specific notification ("FRIDAY is now using its offline voice.", etc.).
 * 5. Prevents overlapping audio.
 */
export async function speakWithSmartFallback(
  text: string,
  config: TTSConfig,
  onStart?: () => void,
  onEnd?: () => void,
  onBoundary?: (charIndex: number, charLength: number) => void,
  onVoiceStatus?: (notification: string) => void
): Promise<{ cancel: () => void; voiceUsed: 'online' | 'offline' }> {
  const profileId = config.selectedProfile || DEFAULT_VOICE_PROFILE;
  const profile = getVoiceProfile(profileId);

  const voiceMode = config.voiceMode || 'auto';
  const isOnlineRequested = voiceMode !== 'offline' && config.provider !== 'browser';
  const targetVoiceId = config.elevenLabsVoiceId || profile.onlineVoiceId;
  const hasApiKey = Boolean(config.elevenLabsApiKey && targetVoiceId);
  const isNetworkOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  // Case 1: Explicitly offline mode or missing online credentials
  if (!isOnlineRequested || !hasApiKey || !isNetworkOnline) {
    if (isOnlineRequested && !isCurrentlyFallbackOffline) {
      isCurrentlyFallbackOffline = true;
      onVoiceStatus?.(getVoiceNotification(profileId, 'offline_active'));
    }
    const result = speakWithBrowserTTS(text, config, onStart, onEnd, onBoundary);
    await result.promise;
    return { cancel: result.cancel, voiceUsed: 'offline' };
  }

  // Case 2: Attempt online voice
  try {
    const elevenResult = await speakWithElevenLabs(
      text,
      config.elevenLabsApiKey!,
      targetVoiceId,
      onStart,
      onEnd
    );

    // If online was previously in fallback mode, notify restoration
    if (isCurrentlyFallbackOffline) {
      isCurrentlyFallbackOffline = false;
      onVoiceStatus?.(getVoiceNotification(profileId, 'online_restored'));
    }

    return { cancel: elevenResult.cancel, voiceUsed: 'online' };
  } catch (err: any) {
    console.warn(`[TTS] Online voice for ${profile.name} unavailable, falling back to offline voice:`, err.message);

    // If user explicitly chose online only, don't speak offline silently
    if (voiceMode === 'online') {
      onVoiceStatus?.(`Online voice (${profile.name}) is currently unavailable.`);
      onEnd?.();
      return { cancel: () => {}, voiceUsed: 'online' };
    }

    if (!isCurrentlyFallbackOffline) {
      isCurrentlyFallbackOffline = true;
      onVoiceStatus?.(getVoiceNotification(profileId, 'offline_active'));
    }

    // Gracefully speak using selected profile's licensed offline voice
    const result = speakWithBrowserTTS(text, config, onStart, onEnd, onBoundary);
    await result.promise;
    return { cancel: result.cancel, voiceUsed: 'offline' };
  }
}

// ═══════════════════════════════════════════════════════════
//  Voice Previews (Isolated, Non-Interfering)
// ═══════════════════════════════════════════════════════════

let activePreviewCancel: (() => void) | null = null;
let activePreviewProfile: VoiceProfileId | null = null;

export function isPreviewPlaying(profileId?: VoiceProfileId): boolean {
  if (!profileId) return !!activePreviewCancel;
  return activePreviewProfile === profileId;
}

export function cancelVoicePreview(): void {
  if (activePreviewCancel) {
    try {
      activePreviewCancel();
    } catch {}
    activePreviewCancel = null;
    activePreviewProfile = null;
  }
}

/**
 * Plays a dedicated short sample for the requested voice profile.
 * - Prevents multiple previews from overlapping.
 * - Does not trigger chat / subtitle states.
 * - Respects online vs offline availability.
 */
export async function playVoicePreview(
  profileId: VoiceProfileId,
  config: TTSConfig,
  onStart?: () => void,
  onEnd?: () => void
): Promise<void> {
  // If this voice preview is already playing, clicking stops it
  if (activePreviewProfile === profileId) {
    cancelVoicePreview();
    onEnd?.();
    return;
  }

  // Cancel any existing preview
  cancelVoicePreview();

  const profile = getVoiceProfile(profileId);
  const sample = profile.sampleText;
  activePreviewProfile = profileId;

  const handleEnd = () => {
    activePreviewCancel = null;
    activePreviewProfile = null;
    onEnd?.();
  };

  const previewConfig: TTSConfig = {
    ...config,
    selectedProfile: profileId,
    elevenLabsVoiceId: profile.onlineVoiceId,
  };

  try {
    const isNetworkOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canUseOnline =
      previewConfig.voiceMode !== 'offline' &&
      previewConfig.provider !== 'browser' &&
      isNetworkOnline &&
      Boolean(previewConfig.elevenLabsApiKey);

    if (canUseOnline) {
      try {
        const eleven = await speakWithElevenLabs(
          sample,
          previewConfig.elevenLabsApiKey!,
          profile.onlineVoiceId,
          onStart,
          handleEnd
        );
        activePreviewCancel = eleven.cancel;
        return;
      } catch (e) {
        // Fall through to offline preview
      }
    }

    // Offline preview with profile-tuned pitch and rate
    const offline = speakWithBrowserTTS(sample, previewConfig, onStart, handleEnd);
    activePreviewCancel = offline.cancel;
    await offline.promise;
  } catch (err) {
    handleEnd();
  }
}

/**
 * Default TTS configuration
 */
export function getDefaultTTSConfig(): TTSConfig {
  const defaultProfile = getVoiceProfile('friday');
  return {
    selectedProfile: 'friday',
    provider: 'auto',
    voiceMode: 'auto',
    rate: 1.0,
    pitch: 1.0,
    volume: 1.0,
    recognitionLang: 'hi-IN',
    elevenLabsApiKey: 'sk_566222fca404ef9fec606ea7c952bb0875d38e81cb8e80c0',
    elevenLabsVoiceId: defaultProfile.onlineVoiceId,
  };
}
