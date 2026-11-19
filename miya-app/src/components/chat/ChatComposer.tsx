import { useState, useRef, useEffect } from 'react';
import { Send, Square, Mic, MicOff } from 'lucide-react';
import { motion } from 'framer-motion';

interface ChatComposerProps {
  onSend: (text: string) => void;
  isTyping: boolean;
  onStop?: () => void;
  isListening?: boolean;
  onToggleVoice?: () => void;
  isVoiceActive?: boolean;
  enterToSend?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export default function ChatComposer({
  onSend,
  isTyping,
  onStop,
  isListening = false,
  onToggleVoice,
  isVoiceActive = false,
  enterToSend = true,
  disabled = false,
  placeholder = 'Type your message, or speak to Friday...',
}: ChatComposerProps) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const newHeight = Math.min(el.scrollHeight, 140);
    el.style.height = `${newHeight}px`;
  }, [text]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (enterToSend) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    } else {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleSend();
      }
    }
  };

  const handleSend = () => {
    if (!text.trim() || isTyping || disabled) return;
    onSend(text.trim());
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  return (
    <div className="p-2.5 border-t border-white/5 bg-black/95 backdrop-blur-md">
      <div className="w-full flex items-end gap-2">
        {/* Voice Toggle button (Rounded Square container: 40px, 22px icon) */}
        {onToggleVoice && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onToggleVoice}
            title={isVoiceActive ? 'Stop Voice Conversation' : 'Start Voice Conversation'}
            className={`w-[40px] h-[40px] rounded-xl flex items-center justify-center shrink-0 transition-all ${
              isListening
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30 animate-pulse'
                : isVoiceActive
                ? 'bg-teal-500 text-white shadow-md shadow-teal-500/30'
                : 'bg-white/5 hover:bg-white/10 text-miya-muted hover:text-white border border-white/10'
            }`}
          >
            {isListening ? (
              <MicOff className="w-[22px] h-[22px]" />
            ) : (
              <Mic className="w-[22px] h-[22px]" />
            )}
          </motion.button>
        )}

        {/* Text Area Container (18px font, rounded-xl) */}
        <div className="flex-1 relative bg-white/5 border border-white/10 focus-within:border-teal-500/50 rounded-xl transition-all">
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled || isTyping}
            placeholder={placeholder}
            className="w-full bg-transparent px-3 py-2 text-app-base text-miya-text placeholder-miya-muted/50 focus:outline-none resize-none max-h-32 overflow-y-auto leading-relaxed"
          />
        </div>

        {/* Send / Stop button (Rounded Square container: 40px, 20-22px icon) */}
        {isTyping ? (
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onStop}
            title="Stop generation"
            className="w-[40px] h-[40px] rounded-xl bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 border border-rose-500/30 flex items-center justify-center shrink-0 transition-all cursor-pointer"
          >
            <Square className="w-[20px] h-[20px] fill-current" />
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleSend}
            disabled={!text.trim() || disabled}
            title="Send message (Enter)"
            className={`w-[40px] h-[40px] rounded-xl flex items-center justify-center shrink-0 transition-all ${
              text.trim()
                ? 'bg-gradient-to-r from-cyber-500 to-teal-500 text-white shadow-md shadow-cyber-500/25 cursor-pointer'
                : 'bg-white/5 text-miya-muted/40 border border-white/10 cursor-not-allowed'
            }`}
          >
            <Send className="w-[20px] h-[20px]" />
          </motion.button>
        )}
      </div>

      {/* Secondary footer information (14px standard) */}
      <div className="w-full flex items-center justify-between text-[14px] text-miya-muted/60 mt-1.5 px-1">
        <span>Enter to send</span>
        {isVoiceActive && (
          <span className="text-teal-400 font-medium flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-ping" />
            Voice Active
          </span>
        )}
      </div>
    </div>
  );
}
