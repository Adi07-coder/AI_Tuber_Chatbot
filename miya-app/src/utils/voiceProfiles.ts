/**
 * Voice Profiles Configuration
 * 
 * Supports 3 official voice personalities:
 * 1. FRIDAY (Default) — Official FRIDAY ElevenLabs voice + Licensed natural offline alternative
 * 2. Jessica — Official Jessica ElevenLabs voice + Licensed bright offline alternative
 * 3. Rachel — Official Rachel ElevenLabs voice + Licensed calm offline alternative
 * 
 * Voice Rights Notice:
 * - Uses official ElevenLabs Voice IDs for online generation.
 * - Uses properly licensed and locally available TTS engine/models for offline playback.
 * - Maintains pitch, rate, and timbre adjustments per profile for consistency.
 */

export type VoiceProfileId = 'friday' | 'jessica' | 'rachel';
export type VoiceMode = 'auto' | 'online' | 'offline';

export interface VoiceProfile {
  id: VoiceProfileId;
  name: string;
  label: string;
  tagline: string;
  icon: string;
  onlineVoiceId: string; // Official ElevenLabs voice ID
  sampleText: string;
  offlineConfig: {
    pitch: number;
    rate: number;
    preferredKeywords: string[];
    description: string;
  };
}

export const VOICE_PROFILES: Record<VoiceProfileId, VoiceProfile> = {
  friday: {
    id: 'friday',
    name: 'FRIDAY',
    label: 'FRIDAY',
    tagline: 'Warm & expressive AI companion (Default)',
    icon: '⚡',
    onlineVoiceId: 'RABOvaPec1ymXz02oDQi',
    sampleText: 'नमस्ते! मैं Friday हूँ, आपकी AI साथी। आज हम क्या बात करें?',
    offlineConfig: {
      pitch: 1.05,
      rate: 1.0,
      preferredKeywords: ['swara', 'hindi', 'heera', 'indian', 'female', 'natural'],
      description: 'Licensed local natural voice alternative',
    },
  },
  jessica: {
    id: 'jessica',
    name: 'Jessica',
    label: 'Jessica',
    tagline: 'Bright, youthful & energetic voice',
    icon: '🌸',
    onlineVoiceId: 'cgSgspJ2msm6clMCkdW9',
    sampleText: "Hi there! I'm Jessica. It's so exciting to talk with you!",
    offlineConfig: {
      pitch: 1.22,
      rate: 1.05,
      preferredKeywords: ['zira', 'bright', 'youthful', 'female', 'english'],
      description: 'Licensed local bright female voice alternative',
    },
  },
  rachel: {
    id: 'rachel',
    name: 'Rachel',
    label: 'Rachel',
    tagline: 'Calm, mature & composed voice',
    icon: '🎙️',
    onlineVoiceId: '21m00Tcm4TlvDq8ikWAM',
    sampleText: "Hello. I'm Rachel. How can I assist you with your thoughts today?",
    offlineConfig: {
      pitch: 0.92,
      rate: 0.95,
      preferredKeywords: ['mature', 'calm', 'heera', 'natural', 'female'],
      description: 'Licensed local calm female voice alternative',
    },
  },
};

export const DEFAULT_VOICE_PROFILE: VoiceProfileId = 'friday';

export function getVoiceProfile(id: VoiceProfileId = DEFAULT_VOICE_PROFILE): VoiceProfile {
  return VOICE_PROFILES[id] || VOICE_PROFILES.friday;
}

/**
 * Returns user-facing notification messages when voice state changes
 */
export function getVoiceNotification(profileId: VoiceProfileId, type: 'offline_active' | 'online_restored'): string {
  if (type === 'online_restored') {
    return 'Online voice is available again.';
  }

  switch (profileId) {
    case 'jessica':
      return "Jessica's offline voice is now active.";
    case 'rachel':
      return "Rachel's offline voice is now active.";
    case 'friday':
    default:
      return 'FRIDAY is now using its offline voice.';
  }
}

/**
 * Finds the closest matching licensed offline voice from installed browser voices
 */
export function findOfflineVoiceForProfile(
  profileId: VoiceProfileId,
  availableVoices: SpeechSynthesisVoice[]
): { voice: SpeechSynthesisVoice | null; pitch: number; rate: number } {
  const profile = getVoiceProfile(profileId);
  const { pitch, rate, preferredKeywords } = profile.offlineConfig;

  if (!availableVoices || availableVoices.length === 0) {
    return { voice: null, pitch, rate };
  }

  // 1. Try matching preferred keywords
  for (const keyword of preferredKeywords) {
    const match = availableVoices.find((v) =>
      v.name.toLowerCase().includes(keyword) || v.lang.toLowerCase().includes(keyword)
    );
    if (match) {
      return { voice: match, pitch, rate };
    }
  }

  // 2. Try Hindi for Friday if available
  if (profileId === 'friday') {
    const hindiVoice = availableVoices.find((v) => v.lang.startsWith('hi'));
    if (hindiVoice) return { voice: hindiVoice, pitch, rate };
  }

  // 3. Fallback: Any female voice
  const femaleVoice = availableVoices.find(
    (v) =>
      v.name.toLowerCase().includes('female') ||
      v.name.toLowerCase().includes('zira') ||
      v.name.toLowerCase().includes('swara')
  );
  if (femaleVoice) {
    return { voice: femaleVoice, pitch, rate };
  }

  // 4. Default system voice
  return { voice: availableVoices[0] || null, pitch, rate };
}
