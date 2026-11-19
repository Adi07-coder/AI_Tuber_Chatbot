import { useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Check, Mic, User } from 'lucide-react';
import type { ChatMessage } from '../../types';
import { MOOD_CONFIGS } from '../../utils/moodConfig';

interface MessageBubbleProps {
  message: ChatMessage;
  isLast?: boolean;
  showTimestamps?: boolean;
  chatDensity?: 'compact' | 'normal' | 'comfortable';
  onRetry?: (text: string) => void;
}

/**
 * Lightweight inline markdown renderer (dynamic typography standard)
 */
function MarkdownContent({ content }: { content: string }) {
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-1.5 text-app-base leading-relaxed break-words font-normal">
      {parts.map((part, index) => {
        // Code Block
        if (part.startsWith('```') && part.endsWith('```')) {
          const lines = part.slice(3, -3).trim().split('\n');
          const firstLine = lines[0].trim();
          const hasLang = /^[a-zA-Z0-9_-]+$/.test(firstLine);
          const lang = hasLang ? firstLine : '';
          const code = (hasLang ? lines.slice(1) : lines).join('\n');

          return (
            <div key={index} className="my-1.5 rounded-xl overflow-hidden bg-black/60 border border-white/10 text-[15px] font-mono">
              {lang && (
                <div className="bg-white/5 px-2.5 py-0.5 text-[13px] text-teal-400 font-semibold border-b border-white/5">
                  {lang}
                </div>
              )}
              <pre className="p-2.5 overflow-x-auto text-emerald-300">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        // Inline text with bold, italic, inline code, and lists
        const paragraphs = part.split(/\n\n+/);
        return (
          <div key={index} className="space-y-1.5">
            {paragraphs.map((para, pIdx) => {
              const lines = para.split('\n');
              return (
                <p key={pIdx} className="leading-relaxed">
                  {lines.map((line, lIdx) => (
                    <span key={lIdx}>
                      {lIdx > 0 && <br />}
                      {renderInline(line)}
                    </span>
                  ))}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode[] {
  // Simple tokenization for **bold**, *italic*, and `code`
  const regex = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
  const parts = text.split(regex);

  return parts.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length >= 4) {
      return <strong key={idx} className="font-semibold text-white">{seg.slice(2, -2)}</strong>;
    }
    if (seg.startsWith('*') && seg.endsWith('*') && seg.length >= 2) {
      return <em key={idx} className="italic text-teal-200">{seg.slice(1, -1)}</em>;
    }
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length >= 2) {
      return (
        <code key={idx} className="px-1.5 py-0.2 rounded-md bg-white/10 text-teal-300 font-mono text-[15px]">
          {seg.slice(1, -1)}
        </code>
      );
    }
    return seg;
  });
}

export default function MessageBubble({
  message,
  isLast: _isLast,
  showTimestamps = false,
  chatDensity = 'normal',
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const moodConfig = message.mood ? MOOD_CONFIGS[message.mood] : null;
  const [copied, setCopied] = useState(false);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const timeFormatted = new Date(message.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const densityMargin = chatDensity === 'compact' ? 'mb-1.5' : chatDensity === 'comfortable' ? 'mb-4' : 'mb-2.5';
  const densityPadding = chatDensity === 'compact' ? 'px-3 py-1.5' : chatDensity === 'comfortable' ? 'px-4 py-3.5' : 'px-3.5 py-2.5';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`group relative flex gap-2.5 ${densityMargin} ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      {/* Friday Avatar (Rounded Square container: 36px) */}
      {!isUser && (
        <div className="w-[36px] h-[36px] rounded-xl bg-gradient-to-br from-cyber-500 to-teal-500 flex items-center justify-center text-sm font-bold shrink-0 text-white shadow-md shadow-cyber-500/20 mt-0.5">
          F
        </div>
      )}

      {/* Message Content Container */}
      <div className={`max-w-[88%] space-y-1 ${isUser ? 'items-end' : 'items-start'}`}>
        {/* Mood indicator for Friday (14px) */}
        {!isUser && moodConfig && (
          <div className="flex items-center gap-1.5 text-app-sm font-medium text-miya-muted/80 pl-1">
            <span>{moodConfig.emoji}</span>
            <span style={{ color: moodConfig.color }}>{moodConfig.hindiLabel}</span>
          </div>
        )}

        {/* Bubble (responsive typography & density padding, rounded-2xl container) */}
        <div
          className={`relative rounded-2xl ${densityPadding} shadow-sm backdrop-blur-md transition-all ${
            isUser
              ? 'bg-gradient-to-br from-cyber-600/90 to-teal-600/80 text-white rounded-tr-xs border border-cyber-400/20'
              : 'bg-white/5 border border-white/5 text-miya-text rounded-tl-xs'
          }`}
        >
          <MarkdownContent content={message.content} />

          {/* Footer inside bubble */}
          {(showTimestamps || message.inputType === 'voice') && (
            <div className="mt-1 flex items-center justify-end gap-1.5 text-app-xs text-white/55">
              {message.inputType === 'voice' && (
                <span className="flex items-center gap-1 text-teal-300/80">
                  <Mic className="w-[13px] h-[13px]" />
                  <span>Voice</span>
                </span>
              )}
              {showTimestamps && <span>{timeFormatted}</span>}
            </div>
          )}
        </div>

        {/* Hover action row */}
        <div className={`opacity-0 group-hover:opacity-100 flex items-center gap-1 px-1 pt-0.5 transition-opacity ${isUser ? 'justify-end' : 'justify-start'}`}>
          <button
            onClick={copyToClipboard}
            title="Copy message"
            className="w-[28px] h-[28px] rounded-lg flex items-center justify-center text-miya-muted/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            {copied ? <Check className="w-[16px] h-[16px] text-teal-400" /> : <Copy className="w-[16px] h-[16px]" />}
          </button>
        </div>
      </div>

      {/* User Avatar (Rounded Square container: 36px) */}
      {isUser && (
        <div className="w-[36px] h-[36px] rounded-xl bg-gradient-to-br from-teal-500 to-cyber-600 flex items-center justify-center shrink-0 text-white shadow-md shadow-teal-500/20 mt-0.5">
          <User className="w-[20px] h-[20px]" />
        </div>
      )}
    </motion.div>
  );
}
