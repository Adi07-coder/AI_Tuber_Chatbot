/**
 * VoiceControls Component
 * Provides microphone and speaker controls with visual feedback.
 * Shows distinct UI for LISTENING / PROCESSING / SPEAKING states.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Volume2, VolumeX, Settings2, Loader2 } from 'lucide-react';
import type { VoiceConversationState } from '../hooks/useSpeechRecognition';

interface VoiceControlsProps {
  isListening: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isSTTSupported: boolean;
  isTTSSupported: boolean;
  interimTranscript: string;
  /** True while voice conversation loop is active */
  isConversationActive: boolean;
  /** Granular state machine state */
  conversationState: VoiceConversationState;
  /** Error from STT/TTS, if any */
  voiceError: string | null;
  /** Currently speaking character / voice profile name */
  speakerName?: string;
  onToggleListen: () => void;
  onToggleMute: () => void;
  onOpenVoiceSettings?: () => void;
}

export default function VoiceControls({
  isListening,
  isSpeaking,
  isMuted,
  isSTTSupported,
  isTTSSupported,
  interimTranscript,
  isConversationActive,
  conversationState,
  voiceError,
  speakerName = 'Friday',
  onToggleListen,
  onToggleMute,
  onOpenVoiceSettings,
}: VoiceControlsProps) {
  const [showTooltip, setShowTooltip] = useState<string | null>(null);

  const isProcessing = conversationState === 'processing';
  const isError = conversationState === 'error' || !!voiceError;

  // Mic button appearance
  const micBtnClass = (() => {
    if (isListening)
      return 'bg-gradient-to-br from-red-500 to-rose-600 shadow-red-500/40';
    if (isProcessing)
      return 'bg-gradient-to-br from-violet-500 to-purple-600 shadow-purple-500/30';
    if (isSpeaking)
      return 'bg-gradient-to-br from-teal-500 to-cyan-600 shadow-teal-500/30';
    if (isError)
      return 'bg-gradient-to-br from-orange-500 to-red-600 shadow-orange-500/30';
    return 'glass glass-hover shadow-black/20 hover:shadow-cyber-500/20';
  })();

  // Mic button tooltip
  const micTooltip = (() => {
    if (isConversationActive) return 'Stop conversation';
    return 'Start voice conversation';
  })();

  // Status text below buttons
  const statusText = (() => {
    if (isError && voiceError) return voiceError;
    if (isListening) return 'Listening...';
    if (isProcessing) return 'Processing...';
    if (isSpeaking) return `${speakerName} is speaking...`;
    if (isConversationActive) return 'Ready...';
    return null;
  })();

  const statusColor = (() => {
    if (isError) return 'text-orange-400/90';
    if (isListening) return 'text-red-400/80';
    if (isProcessing) return 'text-purple-400/80';
    if (isSpeaking) return 'text-teal-400/80';
    return 'text-miya-muted';
  })();

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Interim transcript bubble */}
      <AnimatePresence>
        {isListening && interimTranscript && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.9 }}
            className="glass rounded-xl px-4 py-2.5 max-w-sm text-center"
          >
            <p className="text-[16px] text-miya-text/90 italic">
              {interimTranscript}
              <span className="inline-block w-1 h-4 bg-teal-400 ml-1 animate-pulse" />
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error bubble */}
      <AnimatePresence>
        {isError && voiceError && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="glass rounded-xl px-4 py-2 max-w-xs text-center border border-orange-500/20"
          >
            <p className="text-[14px] text-orange-400/90">{voiceError}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Control buttons (18px design standard: 38-44px rounded-square containers) */}
      <div className="flex items-center gap-2.5">
        {/* Microphone / Conversation Toggle Button */}
        {isSTTSupported && (
          <div className="relative">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onToggleListen}
              onMouseEnter={() => setShowTooltip('mic')}
              onMouseLeave={() => setShowTooltip(null)}
              className={`
                relative w-[44px] h-[44px] rounded-xl flex items-center justify-center cursor-pointer
                transition-all duration-300 shadow-md
                ${micBtnClass}
              `}
            >
              {isProcessing ? (
                <Loader2 className="w-[22px] h-[22px] text-white animate-spin" />
              ) : isConversationActive ? (
                <MicOff className="w-[22px] h-[22px] text-white" />
              ) : (
                <Mic className="w-[22px] h-[22px] text-miya-muted group-hover:text-teal-400" />
              )}

              {/* LISTENING pulse rings */}
              {isListening && (
                <>
                  <motion.div
                    className="absolute inset-0 rounded-xl border-2 border-red-400"
                    animate={{ scale: [1, 1.25, 1], opacity: [0.6, 0, 0.6] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                  />
                  <motion.div
                    className="absolute inset-0 rounded-xl border border-red-300"
                    animate={{ scale: [1, 1.45, 1], opacity: [0.3, 0, 0.3] }}
                    transition={{ duration: 1.5, repeat: Infinity, delay: 0.3 }}
                  />
                </>
              )}

              {/* SPEAKING pulse rings */}
              {isSpeaking && !isListening && (
                <>
                  <motion.div
                    className="absolute inset-0 rounded-xl border-2 border-teal-400"
                    animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0, 0.5] }}
                    transition={{ duration: 1.2, repeat: Infinity }}
                  />
                </>
              )}
            </motion.button>

            {/* Tooltip */}
            <AnimatePresence>
              {showTooltip === 'mic' && (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  className="absolute -top-9 left-1/2 -translate-x-1/2 bg-[#0f1825] border border-white/15 rounded-lg px-2.5 py-1 whitespace-nowrap z-50 shadow-xl"
                >
                  <span className="text-[16px] font-medium text-white">{micTooltip}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Waveform visualizer when LISTENING */}
        <AnimatePresence>
          {isListening && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 'auto', opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="flex items-center gap-0.5 overflow-hidden"
            >
              {[...Array(8)].map((_, i) => (
                <motion.div
                  key={i}
                  className="w-1 rounded-full bg-gradient-to-t from-red-400 to-rose-300"
                  animate={{
                    height: [3, 8 + Math.random() * 14, 3],
                  }}
                  transition={{
                    duration: 0.3 + Math.random() * 0.4,
                    repeat: Infinity,
                    delay: i * 0.05,
                  }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Speaking waveform */}
        <AnimatePresence>
          {isSpeaking && !isListening && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 'auto', opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="flex items-center gap-0.5 overflow-hidden"
            >
              {[...Array(6)].map((_, i) => (
                <motion.div
                  key={i}
                  className="w-1 rounded-full bg-gradient-to-t from-teal-400 to-cyber-400"
                  animate={{
                    height: [3, 7 + Math.random() * 12, 3],
                  }}
                  transition={{
                    duration: 0.4 + Math.random() * 0.3,
                    repeat: Infinity,
                    delay: i * 0.08,
                  }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Volume/Mute Button */}
        {isTTSSupported && (
          <div className="relative">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onToggleMute}
              onMouseEnter={() => setShowTooltip('vol')}
              onMouseLeave={() => setShowTooltip(null)}
              className={`
                w-[38px] h-[38px] rounded-xl flex items-center justify-center cursor-pointer
                transition-all duration-300 shadow-sm
                ${isMuted
                  ? 'glass opacity-60 shadow-black/10'
                  : 'glass glass-hover shadow-black/20 hover:shadow-teal-500/20'
                }
              `}
            >
              {isMuted ? (
                <VolumeX className="w-[20px] h-[20px] text-miya-muted" />
              ) : (
                <Volume2 className="w-[20px] h-[20px] text-teal-400" />
              )}
            </motion.button>

            {/* Tooltip */}
            <AnimatePresence>
              {showTooltip === 'vol' && (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  className="absolute -top-9 left-1/2 -translate-x-1/2 bg-[#0f1825] border border-white/15 rounded-lg px-2.5 py-1 whitespace-nowrap z-50 shadow-xl"
                >
                  <span className="text-[16px] font-medium text-white">
                    {isMuted ? 'Unmute voice' : 'Mute voice'}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Voice Settings Button */}
        {onOpenVoiceSettings && (
          <motion.button
            whileHover={{ scale: 1.05, rotate: 45 }}
            whileTap={{ scale: 0.95 }}
            onClick={onOpenVoiceSettings}
            className="w-[36px] h-[36px] rounded-xl glass glass-hover flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
          >
            <Settings2 className="w-[18px] h-[18px] text-miya-muted" />
          </motion.button>
        )}
      </div>

      {/* Status text (14-16px standard) */}
      <AnimatePresence mode="wait">
        {statusText && (
          <motion.p
            key={conversationState}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className={`text-[15px] font-medium ${statusColor}`}
          >
            {statusText}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
