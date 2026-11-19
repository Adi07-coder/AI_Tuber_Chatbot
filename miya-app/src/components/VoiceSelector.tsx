import React, { useState, useEffect, useCallback } from 'react';
import {
  VOICE_PROFILES,
  type VoiceProfileId,
} from '../utils/voiceProfiles';
import { playVoicePreview, cancelVoicePreview } from '../services/speechService';
import type { TTSConfig } from '../types/speech';

interface VoiceSelectorProps {
  selectedProfile: VoiceProfileId;
  onSelectProfile: (id: VoiceProfileId) => void;
  config: TTSConfig;
  className?: string;
  onOpenSettings?: () => void;
}

const PROFILE_IDS: VoiceProfileId[] = ['friday', 'jessica', 'rachel'];

export default function VoiceSelector({
  selectedProfile,
  onSelectProfile,
  config,
  className = '',
  onOpenSettings,
}: VoiceSelectorProps) {
  const [activePreview, setActivePreview] = useState<VoiceProfileId | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Monitor network status for online/offline indicator
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      cancelVoicePreview();
    };
  }, []);

  const handleTogglePreview = useCallback(
    async (profileId: VoiceProfileId, e: React.MouseEvent) => {
      e.stopPropagation(); // Avoid triggering profile switch when preview clicked

      if (activePreview === profileId) {
        cancelVoicePreview();
        setActivePreview(null);
        return;
      }

      setActivePreview(profileId);

      await playVoicePreview(
        profileId,
        config,
        () => {
          setActivePreview(profileId);
        },
        () => {
          setActivePreview(null);
        }
      );
    },
    [activePreview, config]
  );

  const getStatusText = (_profileId: VoiceProfileId) => {
    const isOnlineAvailable = isOnline && config.voiceMode !== 'offline' && Boolean(config.elevenLabsApiKey);
    if (isOnlineAvailable) {
      return 'Online ElevenLabs Voice';
    }
    return 'Licensed Offline Local Voice';
  };

  return (
    <div
      className={`flex items-center gap-1 p-1 rounded-xl bg-black/70 border border-white/10 backdrop-blur-md shadow-lg select-none ${className}`}
      role="radiogroup"
      aria-label="Voice Selection"
    >
      {PROFILE_IDS.map((id) => {
        const profile = VOICE_PROFILES[id];
        const isSelected = selectedProfile === id;
        const isPlaying = activePreview === id;
        const onlineReady = isOnline && config.voiceMode !== 'offline' && Boolean(config.elevenLabsApiKey);

        return (
          <div
            key={id}
            onClick={() => onSelectProfile(id)}
            title={`${profile.name}: ${profile.tagline}\nStatus: ${getStatusText(id)}`}
            className={`group relative flex items-center gap-1.5 px-2.5 py-1 rounded-lg cursor-pointer transition-all duration-200 text-[14px] font-medium ${
              isSelected
                ? 'bg-teal-500/20 text-white border border-teal-500/40 shadow-sm shadow-teal-500/10'
                : 'text-miya-muted/80 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            {/* Status Indicator Dot */}
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                onlineReady
                  ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]'
                  : 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.8)]'
              }`}
              title={onlineReady ? 'Online AI Voice Ready' : 'Licensed Offline Voice Ready'}
            />

            {/* Profile Icon */}
            <span className="text-sm shrink-0 leading-none">{profile.icon}</span>

            {/* Profile Name */}
            <span className={`tracking-wide uppercase ${isSelected ? 'font-bold text-white' : 'font-medium'}`}>
              {profile.name}
            </span>

            {/* Preview Play/Stop Button */}
            <button
              type="button"
              onClick={(e) => handleTogglePreview(id, e)}
              className={`ml-0.5 w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                isPlaying
                  ? 'bg-teal-500 text-black shadow-sm shadow-teal-400'
                  : 'text-miya-muted hover:text-teal-300 hover:bg-white/10'
              }`}
              title={isPlaying ? `Stop ${profile.name} preview` : `Preview ${profile.name} voice`}
              aria-label={`Preview ${profile.name} voice`}
            >
              {isPlaying ? (
                <span className="w-2 h-2 rounded-[2px] bg-black animate-pulse" />
              ) : (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              )}
            </button>
          </div>
        );
      })}

      {/* Optional Quick Settings Link */}
      {onOpenSettings && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-6 h-6 rounded-lg ml-0.5 flex items-center justify-center text-miya-muted/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="Open Voice Settings"
          aria-label="Open Voice Settings"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      )}
    </div>
  );
}
