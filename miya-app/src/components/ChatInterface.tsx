import { useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowDown, Sparkles } from 'lucide-react';
import type { ChatMessage } from '../types';
import MessageBubble from './chat/MessageBubble';
import ChatComposer from './chat/ChatComposer';

interface ChatInterfaceProps {
  messages: ChatMessage[];
  isTyping: boolean;
  streamingText: string;
  onSendMessage: (text: string) => void;
  onStopGeneration?: () => void;
  isListening?: boolean;
  onToggleVoice?: () => void;
  isVoiceActive?: boolean;
  enterToSend?: boolean;
  autoScroll?: boolean;
  showTimestamps?: boolean;
  chatDensity?: 'compact' | 'normal' | 'comfortable';
}

export default function ChatInterface({
  messages,
  isTyping,
  streamingText,
  onSendMessage,
  onStopGeneration,
  isListening = false,
  onToggleVoice,
  isVoiceActive = false,
  enterToSend = true,
  autoScroll = true,
  showTimestamps = false,
  chatDensity = 'normal',
}: ChatInterfaceProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const isNearBottomRef = useRef(true);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceToBottom < 100;
    isNearBottomRef.current = near;
    setShowScrollBottom(!near && el.scrollHeight > el.clientHeight + 200);
  }, []);

  const scrollToBottom = (smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  };

  // Auto-scroll when new messages or streaming chunks arrive, IF autoScroll is enabled and user was already near bottom
  useEffect(() => {
    if (autoScroll && isNearBottomRef.current) {
      scrollToBottom(false);
    }
  }, [messages, streamingText, isTyping, autoScroll]);

  return (
    <div className="h-full w-full flex flex-col bg-transparent relative overflow-hidden">
      {/* ── Messages Container (18px standard) ────────────────────── */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-2 custom-scrollbar"
      >
        {/* Empty State */}
        {messages.length === 0 && !streamingText && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="h-full flex flex-col items-center justify-center text-center p-3 space-y-3 max-w-xs mx-auto my-auto"
          >
            <div className="w-[44px] h-[44px] rounded-xl bg-gradient-to-br from-cyber-500 to-teal-500 flex items-center justify-center text-xl font-bold shadow-md shadow-cyber-500/20 text-white">
              F
            </div>
            <div className="space-y-1">
              <h2 className="text-[18px] font-bold text-white">Friday AI VTuber</h2>
              <p className="text-[14px] text-miya-muted/80 leading-relaxed">
                नमस्ते! मैं Friday हूँ, आपकी AI VTuber साथी। मुझसे हिंदी, मराठी या English में बात कर सकते हैं!
              </p>
            </div>

            <div className="flex flex-col gap-1.5 w-full pt-1.5">
              {[
                'नमस्ते Friday! 🌸',
                'कैसी हो आज? 💬',
                'Tell me a fun fact! ✨',
                'Let\'s practice coding 💻',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => onSendMessage(suggestion)}
                  className="p-2 text-[14px] text-left rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-cyber-200 transition-all cursor-pointer flex items-center gap-2"
                >
                  <Sparkles className="w-[16px] h-[16px] text-teal-400 shrink-0" />
                  <span className="truncate">{suggestion}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* Message list */}
        {messages.map((msg, i) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            isLast={i === messages.length - 1}
            showTimestamps={showTimestamps}
            chatDensity={chatDensity}
          />
        ))}

        {/* Live Streaming Response Bubble (dynamic typography, rounded-2xl) */}
        {isTyping && streamingText && (
          <div className="flex justify-start mb-2 gap-2.5">
            <div className="w-[36px] h-[36px] rounded-xl bg-gradient-to-br from-cyber-500 to-teal-500 flex items-center justify-center text-sm font-bold text-white shadow-md shadow-cyber-500/20 mt-0.5 shrink-0">
              F
            </div>
            <div className="max-w-[88%] bg-white/5 border border-white/5 rounded-2xl rounded-tl-xs px-4 py-3 text-app-base text-miya-text shadow-sm">
              <p className="whitespace-pre-wrap leading-relaxed">{streamingText}</p>
              <span className="inline-block w-1.5 h-4 bg-teal-400 ml-1 animate-pulse align-middle" />
            </div>
          </div>
        )}

        {/* Thinking Indicator (rounded-xl) */}
        {isTyping && !streamingText && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2.5 mb-2"
          >
            <div className="w-[36px] h-[36px] rounded-xl bg-gradient-to-br from-cyber-500 to-teal-500 flex items-center justify-center text-sm font-bold text-white shrink-0">
              F
            </div>
            <div className="bg-white/5 border border-white/5 rounded-xl px-3 py-1.5 flex items-center gap-2">
              <span className="text-app-sm text-miya-muted font-medium">Friday सोच रही है...</span>
              <div className="flex gap-1 items-center">
                <div className="w-1.5 h-1.5 rounded-full bg-cyber-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-1.5 h-1.5 rounded-full bg-cyber-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* ── Scroll To Bottom Floating Pill ─────────────────────── */}
      <AnimatePresence>
        {showScrollBottom && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-20 right-6 p-2 rounded-xl bg-cyber-600/90 text-white shadow-xl hover:bg-cyber-500 backdrop-blur-md transition-all cursor-pointer flex items-center gap-1.5 px-3 text-app-sm"
          >
            <ArrowDown className="w-[16px] h-[16px]" />
            <span>Scroll down</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* ── Chat Composer ──────────────────────────────────────── */}
      <ChatComposer
        onSend={onSendMessage}
        isTyping={isTyping}
        onStop={onStopGeneration}
        isListening={isListening}
        onToggleVoice={onToggleVoice}
        isVoiceActive={isVoiceActive}
        enterToSend={enterToSend}
      />
    </div>
  );
}
