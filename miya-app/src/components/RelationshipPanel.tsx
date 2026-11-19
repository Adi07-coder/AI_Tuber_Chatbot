import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, Edit2, Check, X, Plus } from 'lucide-react';
import type { RelationshipState, Memory } from '../types';
import { getRelationshipTier } from '../utils/emotionDetector';
import { useMiyaStore } from '../store/useMiyaStore';

interface RelationshipPanelProps {
  relationship: RelationshipState;
  memories: Memory[];
  onClose: () => void;
}

export default function RelationshipPanel({
  relationship,
  memories,
  onClose,
}: RelationshipPanelProps) {
  const tierInfo = getRelationshipTier(relationship.affection);
  const { removeMemory, updateMemory, addMemory, clearMemories } = useMiyaStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [newContent, setNewContent] = useState('');
  const [newType, setNewType] = useState<'fact' | 'preference' | 'event'>('fact');

  const sortedMemories = [...memories].sort((a, b) => b.timestamp - a.timestamp);

  const startEdit = (mem: Memory) => {
    setEditingId(mem.id);
    setEditText(mem.content);
  };

  const saveEdit = (id: string) => {
    if (editText.trim()) {
      updateMemory(id, editText.trim());
    }
    setEditingId(null);
    setEditText('');
  };

  const handleAddMemory = () => {
    if (!newContent.trim()) return;
    addMemory({
      id: `mem-${Date.now()}-manual`,
      type: newType,
      content: newContent.trim(),
      timestamp: Date.now(),
      importance: 7,
    });
    setNewContent('');
    setIsAdding(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 300 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 300 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className="absolute inset-0 z-50 glass-strong flex flex-col overflow-hidden shadow-2xl"
    >
      {/* Header (18px standard) */}
      <div className="px-5 py-3.5 flex items-center justify-between relative border-b border-white/10">
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-teal-500/30 to-transparent" />
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500/25 to-cyber-500/20 flex items-center justify-center border border-teal-500/30 shadow-md">
            <span className="text-xl">💖</span>
          </div>
          <div>
            <h2 className="text-[20px] font-bold text-white tracking-tight leading-tight">रिश्ता</h2>
            <p className="text-[14px] text-miya-muted/80 font-medium">Relationship Status</p>
          </div>
        </div>
        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={onClose}
          className="w-9 h-9 rounded-xl glass glass-hover flex items-center justify-center text-miya-muted hover:text-white cursor-pointer transition-all duration-200 text-base font-bold shadow-md"
        >
          ✕
        </motion.button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Relationship Tier (18px standard) */}
        <div className="relative glass rounded-2xl p-4 text-center overflow-hidden shadow-xl border border-white/10">
          <div className="absolute inset-0 bg-gradient-to-br from-teal-500/10 to-cyber-500/5" />
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-teal-400/40 to-transparent" />
          <div className="relative">
            <div className="text-[22px] mb-2 font-bold tracking-tight" style={{ color: tierInfo.color }}>
              {tierInfo.label}
            </div>
            <div className="flex items-center justify-center gap-3 text-[14px] text-miya-muted/80 font-medium">
              <span className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-xl border border-white/5">
                <span className="text-sm">📅</span>
                {relationship.daysKnown} दिन
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
              <span className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-xl border border-white/5">
                <span className="text-sm">💬</span>
                {relationship.totalMessages} संदेश
              </span>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="space-y-3">
          <StatBar
            label="प्यार (Affection)"
            value={relationship.affection}
            color="from-teal-500 to-rose-400"
            bgColor="sakura"
            emoji="💕"
          />
          <StatBar
            label="भरोसा (Trust)"
            value={relationship.trust}
            color="from-cyber-500 to-blue-400"
            bgColor="lavender"
            emoji="🤝"
          />
          <StatBar
            label="करीबी (Intimacy)"
            value={relationship.intimacy}
            color="from-purple-500 to-pink-400"
            bgColor="purple"
            emoji="💖"
          />
        </div>

        {/* Milestones (18px heading) */}
        <div className="glass rounded-2xl p-4 shadow-xl border border-white/10">
          <h3 className="text-[18px] font-bold text-white mb-3 uppercase tracking-wider flex items-center gap-2.5">
            <span className="text-lg">🏆</span> Milestones
          </h3>
          <div className="space-y-2">
            <MilestoneItem
              unlocked={relationship.totalMessages >= 1}
              label="पहली बात"
              desc="First conversation"
              icon="💬"
            />
            <MilestoneItem
              unlocked={relationship.totalMessages >= 10}
              label="नई दोस्ती"
              desc="10 messages exchanged"
              icon="🤝"
            />
            <MilestoneItem
              unlocked={relationship.totalMessages >= 50}
              label="अच्छे दोस्त"
              desc="50 messages exchanged"
              icon="💛"
            />
            <MilestoneItem
              unlocked={relationship.affection >= 50}
              label="दिल करीब"
              desc="Affection reached 50"
              icon="💗"
            />
            <MilestoneItem
              unlocked={relationship.affection >= 80}
              label="सच्चा प्यार"
              desc="Affection reached 80"
              icon="💕"
            />
            <MilestoneItem
              unlocked={relationship.trust >= 70}
              label="पूरा भरोसा"
              desc="Trust reached 70"
              icon="🔐"
            />
          </div>
        </div>

        {/* Memories (Dynamic typography standard) */}
        <div className="glass rounded-2xl p-4 shadow-xl border border-white/10">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-app-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span className="text-lg">🧠</span>
              <span>Friday को याद है...</span>
              <span className="text-app-xs text-miya-muted/70 lowercase font-normal">({sortedMemories.length})</span>
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsAdding(!isAdding)}
                className="px-2 py-1 rounded-lg bg-teal-500/15 border border-teal-500/30 text-app-xs text-teal-300 hover:bg-teal-500/25 transition-all flex items-center gap-1 cursor-pointer"
                title="Add a memory"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
              {sortedMemories.length > 0 && (
                <button
                  onClick={() => {
                    if (window.confirm('Clear all memories?')) clearMemories();
                  }}
                  className="px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-app-xs text-red-300 hover:bg-red-500/20 transition-all cursor-pointer"
                  title="Clear all memories"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* New Memory Input Row */}
          <AnimatePresence>
            {isAdding && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-3 p-3 rounded-xl bg-white/5 border border-teal-500/30 space-y-2 overflow-hidden"
              >
                <input
                  type="text"
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="e.g., User loves Japanese tea..."
                  className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white text-app-sm focus:outline-none focus:border-teal-400"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddMemory();
                    if (e.key === 'Escape') setIsAdding(false);
                  }}
                  autoFocus
                />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {(['fact', 'preference', 'event'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setNewType(t)}
                        className={`px-2 py-0.5 rounded text-app-xs capitalize cursor-pointer ${
                          newType === t ? 'bg-teal-500/30 text-teal-300 border border-teal-500/50' : 'text-miya-muted/70 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setIsAdding(false)}
                      className="px-2.5 py-1 rounded-lg text-app-xs text-miya-muted hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddMemory}
                      disabled={!newContent.trim()}
                      className="px-3 py-1 rounded-lg bg-teal-500 text-black font-semibold text-app-xs hover:bg-teal-400 disabled:opacity-40 cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* List of Memories */}
          {sortedMemories.length === 0 ? (
            <div className="text-center py-4 text-miya-muted/60 text-app-sm">
              अभी तक कोई यादें दर्ज नहीं हैं। बातचीत जारी रखें!
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
              {sortedMemories.map((mem) => {
                const isEditing = editingId === mem.id;
                return (
                  <div
                    key={mem.id}
                    className="text-app-sm text-miya-text/95 bg-white/5 rounded-xl px-3 py-2 flex items-start justify-between gap-2 border border-white/10 hover:border-teal-500/30 transition-all group"
                  >
                    <span className="text-base mt-0.5 shrink-0">
                      {mem.type === 'fact' ? '📌' : mem.type === 'preference' ? '⭐' : '💭'}
                    </span>

                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(mem.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="flex-1 px-2 py-1 rounded bg-black/60 border border-teal-500/50 text-white text-app-sm focus:outline-none"
                          autoFocus
                        />
                        <button
                          onClick={() => saveEdit(mem.id)}
                          className="p-1 rounded text-teal-400 hover:bg-teal-500/20 cursor-pointer"
                          title="Save"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="p-1 rounded text-miya-muted hover:bg-white/10 cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="flex-1 leading-relaxed break-words">{mem.content}</span>
                        <div className="flex items-center gap-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                          <button
                            onClick={() => startEdit(mem)}
                            className="p-1 rounded text-miya-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
                            title="Edit memory"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => removeMemory(mem.id)}
                            className="p-1 rounded text-miya-muted hover:text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                            title="Delete memory"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function StatBar({
  label,
  value,
  color,
  bgColor,
  emoji,
}: {
  label: string;
  value: number;
  color: string;
  bgColor: string;
  emoji: string;
}) {
  const glowMap: Record<string, string> = {
    sakura: 'rgba(0, 255, 204, 0.15)',
    lavender: 'rgba(0, 184, 255, 0.15)',
    purple: 'rgba(77, 210, 255, 0.15)',
  };

  return (
    <div className="glass rounded-xl p-3.5 shadow-md border border-white/10">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[16px] text-white flex items-center gap-2 font-medium">
          <span className="text-base">{emoji}</span> {label}
        </span>
        <span className="text-[15px] font-bold text-teal-300 tabular-nums">{value}/100</span>
      </div>
      <div className="w-full h-2.5 bg-white/10 rounded-full overflow-hidden relative shadow-inner">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          className={`h-full rounded-full bg-gradient-to-r ${color} relative`}
          style={{ boxShadow: `0 0 16px ${glowMap[bgColor]}` }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-shimmer" />
        </motion.div>
      </div>
    </div>
  );
}

function MilestoneItem({
  unlocked,
  label,
  desc,
  icon,
}: {
  unlocked: boolean;
  label: string;
  desc: string;
  icon: string;
}) {
  return (
    <div
      className={`flex items-center gap-3 p-2.5 rounded-xl transition-all duration-300 ${
        unlocked ? 'bg-teal-500/10 border border-teal-500/25 shadow-sm' : 'opacity-40'
      }`}
    >
      <div
        className={`w-9 h-9 rounded-lg flex items-center justify-center text-base shadow-sm shrink-0 ${
          unlocked
            ? 'bg-gradient-to-br from-cyber-500/25 to-teal-500/25 border border-teal-500/30'
            : 'bg-white/5 border border-white/10'
        }`}
      >
        {unlocked ? icon : '🔒'}
      </div>
      <div>
        <div className="text-[16px] font-semibold text-white/95 leading-tight">{label}</div>
        <div className="text-[13px] text-miya-muted/80">{desc}</div>
      </div>
      {unlocked && (
        <div className="ml-auto text-teal-400 text-base font-bold pr-1">✓</div>
      )}
    </div>
  );
}
