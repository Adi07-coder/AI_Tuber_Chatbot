import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  MessageSquare,
  Trash2,
  Edit2,
  Settings,
  Heart,
  Download,
  Upload,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { Conversation, ConversationGroup } from '../../types';
import { formatConversationTime } from '../../hooks/useConversations';

interface ChatSidebarProps {
  groups: ConversationGroup[];
  activeId: string | null;
  searchQuery: string;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onSearchChange: (query: string) => void;
  onOpenSettings: () => void;
  onOpenRelationship: () => void;
  onExportJSON: () => void;
  onImportJSON: (file: File) => Promise<{ success: boolean; count: number; error?: string }>;
  onCollapse?: () => void;
  isCollapsed?: boolean;
  onExpand?: () => void;
}

export default function ChatSidebar({
  groups,
  activeId,
  searchQuery,
  onSelectConversation,
  onNewConversation,
  onRenameConversation,
  onDeleteConversation,
  onSearchChange,
  onOpenSettings,
  onOpenRelationship,
  onExportJSON,
  onImportJSON,
  onCollapse,
  isCollapsed = false,
  onExpand,
}: ChatSidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [hoveredTooltip, setHoveredTooltip] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const startRename = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const saveRename = (id: string, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (editTitle.trim()) {
      onRenameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const cancelRename = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const res = await onImportJSON(file);
      if (res.success) {
        alert(`Successfully imported ${res.count} conversations!`);
      } else {
        alert(`Import failed: ${res.error}`);
      }
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // ── COLLAPSED ICON RAIL (56px with 38-40px Rounded-Square Containers & 20-22px Icons) ──
  if (isCollapsed) {
    return (
      <div className="h-full w-full flex flex-col items-center py-3 bg-black/95 border-r border-white/5 text-miya-text select-none z-20 shrink-0">
        {/* Logo / Expand Trigger (38-40px Rounded Square) */}
        <div className="relative mb-3">
          <button
            onClick={onExpand}
            onMouseEnter={() => setHoveredTooltip('expand-logo')}
            onMouseLeave={() => setHoveredTooltip(null)}
            className="w-[38px] h-[38px] rounded-xl bg-gradient-to-br from-cyber-500/80 to-teal-500/80 flex items-center justify-center font-bold text-sm text-white shadow-md shadow-cyber-500/20 hover:scale-105 transition-transform cursor-pointer"
            aria-label="Expand sidebar"
          >
            F
          </button>
          {hoveredTooltip === 'expand-logo' && (
            <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#0f1825] border border-white/15 text-[16px] font-medium text-white whitespace-nowrap shadow-xl pointer-events-none">
              Expand sidebar
            </div>
          )}
        </div>

        {/* New Chat Button */}
        <div className="relative mb-2">
          <button
            onClick={onNewConversation}
            onMouseEnter={() => setHoveredTooltip('new-chat')}
            onMouseLeave={() => setHoveredTooltip(null)}
            className="w-[38px] h-[38px] rounded-xl flex items-center justify-center bg-teal-500/10 hover:bg-teal-500/20 text-teal-400 hover:text-white transition-colors cursor-pointer border border-teal-500/20"
            aria-label="New conversation"
          >
            <Plus className="w-[20px] h-[20px]" strokeWidth={2.2} />
          </button>
          {hoveredTooltip === 'new-chat' && (
            <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#0f1825] border border-white/15 text-[16px] font-medium text-white whitespace-nowrap shadow-xl pointer-events-none">
              New conversation
            </div>
          )}
        </div>

        {/* Search Button */}
        <div className="relative mb-2">
          <button
            onClick={onExpand}
            onMouseEnter={() => setHoveredTooltip('search')}
            onMouseLeave={() => setHoveredTooltip(null)}
            className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Search conversations"
          >
            <Search className="w-[20px] h-[20px]" strokeWidth={2.2} />
          </button>
          {hoveredTooltip === 'search' && (
            <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#0f1825] border border-white/15 text-[16px] font-medium text-white whitespace-nowrap shadow-xl pointer-events-none">
              Search
            </div>
          )}
        </div>

        {/* History Button */}
        <div className="relative mb-2">
          <button
            onClick={onExpand}
            onMouseEnter={() => setHoveredTooltip('history')}
            onMouseLeave={() => setHoveredTooltip(null)}
            className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Conversation history"
          >
            <MessageSquare className="w-[20px] h-[20px]" strokeWidth={2.2} />
          </button>
          {hoveredTooltip === 'history' && (
            <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#0f1825] border border-white/15 text-[16px] font-medium text-white whitespace-nowrap shadow-xl pointer-events-none">
              Conversations
            </div>
          )}
        </div>

        {/* Bottom items */}
        <div className="mt-auto flex flex-col items-center gap-2">
          {/* Memory / Affection Button */}
          <div className="relative">
            <button
              onClick={onOpenRelationship}
              onMouseEnter={() => setHoveredTooltip('memory')}
              onMouseLeave={() => setHoveredTooltip(null)}
              className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-rose-400 hover:text-white hover:bg-rose-500/20 transition-colors cursor-pointer"
              aria-label="Affection & Memory"
            >
              <Heart className="w-[20px] h-[20px]" strokeWidth={2.2} />
            </button>
            {hoveredTooltip === 'memory' && (
              <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#0f1825] border border-white/15 text-[16px] font-medium text-white whitespace-nowrap shadow-xl pointer-events-none">
                Affection & Memory
              </div>
            )}
          </div>

          {/* Settings Button */}
          <div className="relative">
            <button
              onClick={onOpenSettings}
              onMouseEnter={() => setHoveredTooltip('settings')}
              onMouseLeave={() => setHoveredTooltip(null)}
              className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-cyber-400 hover:text-white hover:bg-cyber-500/20 transition-colors cursor-pointer"
              aria-label="Settings"
            >
              <Settings className="w-[20px] h-[20px]" strokeWidth={2.2} />
            </button>
            {hoveredTooltip === 'settings' && (
              <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#0f1825] border border-white/15 text-[16px] font-medium text-white whitespace-nowrap shadow-xl pointer-events-none">
                Settings
              </div>
            )}
          </div>

          {/* Expand toggle */}
          <div className="relative">
            <button
              onClick={onExpand}
              onMouseEnter={() => setHoveredTooltip('expand')}
              onMouseLeave={() => setHoveredTooltip(null)}
              className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-miya-muted/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="w-[20px] h-[20px]" strokeWidth={2.2} />
            </button>
            {hoveredTooltip === 'expand' && (
              <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#0f1825] border border-white/15 text-[16px] font-medium text-white whitespace-nowrap shadow-xl pointer-events-none">
                Expand sidebar
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── FULL EXPANDED SIDEBAR (260px with 18px Standard Typography & 20-22px Icons) ──
  return (
    <div className="h-full w-full flex flex-col bg-black/95 backdrop-blur-xl border-r border-white/5 text-miya-text select-none">
      {/* ── Brand Header ────────────────────────────────────────── */}
      <div className="p-3.5 flex items-center justify-between border-b border-white/5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-[38px] h-[38px] rounded-xl bg-gradient-to-br from-cyber-500 to-teal-500 flex items-center justify-center font-bold text-base text-white shadow-md shadow-cyber-500/20 shrink-0">
            F
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[18px] leading-tight tracking-wide bg-gradient-to-r from-cyber-300 to-teal-300 bg-clip-text text-transparent">
                Friday AI
              </span>
              <span className="text-[11px] px-1.5 py-0.2 rounded-md bg-teal-500/15 text-teal-400 font-semibold border border-teal-500/30">
                v2.0
              </span>
            </div>
            <p className="text-[13px] text-miya-muted/80">AI Virtual Companion</p>
          </div>
        </div>

        {/* Collapse button (38px rounded-square, 20-22px icon) */}
        {onCollapse && (
          <button
            onClick={onCollapse}
            className="w-[36px] h-[36px] rounded-xl glass glass-hover flex items-center justify-center text-miya-muted hover:text-white transition-colors cursor-pointer shrink-0"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <ChevronLeft className="w-[20px] h-[20px]" strokeWidth={2.2} />
          </button>
        )}
      </div>

      {/* ── Actions: New Chat & Search ──────────────────────────── */}
      <div className="p-3 space-y-2 shrink-0">
        {/* New Conversation (dynamic typography) */}
        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={onNewConversation}
          className="w-full min-h-[46px] flex items-center justify-center gap-2.5 py-2 px-3 rounded-xl bg-gradient-to-r from-cyber-500/20 to-teal-500/20 hover:from-cyber-500/30 hover:to-teal-500/30 border border-teal-500/30 text-app-base font-semibold text-teal-300 hover:text-white transition-all shadow-sm cursor-pointer"
        >
          <Plus className="w-[20px] h-[20px] shrink-0" strokeWidth={2.4} />
          <span>New Chat</span>
        </motion.button>

        {/* Search Input (dynamic typography) */}
        <div className="relative flex items-center">
          <Search className="w-[18px] h-[18px] text-miya-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" strokeWidth={2.2} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search conversations..."
            className="w-full min-h-[42px] pl-10 pr-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-app-base text-white placeholder-miya-muted/60 focus:outline-none focus:border-teal-500/50 transition-colors"
          />
        </div>
      </div>

      {/* ── Conversations List ──────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-2.5 space-y-3">
        {groups.length === 0 ? (
          <div className="text-center py-8 px-3">
            <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center mx-auto mb-2 text-miya-muted/40">
              <MessageSquare className="w-7 h-7" strokeWidth={2} />
            </div>
            <p className="text-app-base font-medium text-miya-muted">No conversations yet</p>
            <p className="text-app-sm text-miya-muted/60 mt-0.5">Start chatting with Friday!</p>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.label} className="space-y-1">
              {/* Section Heading */}
              <div className="px-2.5 py-1 text-app-xs font-semibold text-miya-muted uppercase tracking-wider">
                {group.label}
              </div>
              {group.items.map((conv) => {
                const isActive = conv.id === activeId;
                const isEditing = conv.id === editingId;

                return (
                  <div
                    key={conv.id}
                    onClick={() => onSelectConversation(conv.id)}
                    className={`group relative min-h-[46px] flex items-center justify-between px-2.5 py-1.5 rounded-xl cursor-pointer transition-all ${
                      isActive
                        ? 'bg-teal-500/15 text-white border border-teal-500/40 shadow-sm'
                        : 'text-miya-muted hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {/* Conversation Title & Timestamp */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className={`w-[32px] h-[32px] rounded-lg flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-teal-500/20 text-teal-400' : 'bg-white/5 text-miya-muted/70'
                      }`}>
                        <MessageSquare className="w-[18px] h-[18px]" strokeWidth={2.2} />
                      </div>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveRename(conv.id);
                            if (e.key === 'Escape') cancelRename(e as any);
                          }}
                          onBlur={() => saveRename(conv.id)}
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                          className="bg-black/80 text-app-base text-white px-2 py-0.5 rounded-lg border border-teal-500/60 w-full focus:outline-none"
                        />
                      ) : (
                        <div className="min-w-0 flex-1">
                          <p className="text-app-base font-medium leading-snug truncate text-white/95">
                            {conv.title}
                          </p>
                          <p className="text-app-xs text-miya-muted/70 truncate mt-0.5">
                            {formatConversationTime(conv.updatedAt)}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Actions: Edit & Delete (Rounded Square buttons) */}
                    {!isEditing && (
                      <div className="hidden group-hover:flex items-center gap-1 shrink-0 ml-1.5">
                        <button
                          onClick={(e) => startRename(conv, e)}
                          title="Rename"
                          className="w-[28px] h-[28px] rounded-lg flex items-center justify-center text-miya-muted/80 hover:text-white hover:bg-white/10 transition-colors"
                        >
                          <Edit2 className="w-[16px] h-[16px]" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(conv.id);
                          }}
                          title="Delete"
                          className="w-[28px] h-[28px] rounded-lg flex items-center justify-center text-miya-muted/80 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="w-[16px] h-[16px]" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* ── Footer Controls (18px standard, rounded-square icon containers) ── */}
      <div className="p-3 border-t border-white/5 space-y-1.5 shrink-0">
        {/* Export / Import (16px text, rounded-xl buttons) */}
        <div className="grid grid-cols-2 gap-1.5 mb-0.5">
          <button
            onClick={onExportJSON}
            title="Export chat history as JSON"
            className="min-h-[40px] flex items-center justify-center gap-2 py-1.5 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[16px] font-medium text-miya-muted hover:text-white transition-colors cursor-pointer"
          >
            <Download className="w-[18px] h-[18px]" />
            <span>Export</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Import conversations JSON"
            className="min-h-[40px] flex items-center justify-center gap-2 py-1.5 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[16px] font-medium text-miya-muted hover:text-white transition-colors cursor-pointer"
          >
            <Upload className="w-[18px] h-[18px]" />
            <span>Import</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".json"
            className="hidden"
          />
        </div>

        {/* Affection & Memory (dynamic typography) */}
        <button
          onClick={onOpenRelationship}
          className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-app-base font-medium text-miya-muted hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <div className="w-[32px] h-[32px] rounded-lg bg-rose-500/10 flex items-center justify-center text-rose-400 shrink-0">
            <Heart className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </div>
          <span>Affection & Memory</span>
        </button>

        {/* Settings (dynamic typography) */}
        <button
          onClick={onOpenSettings}
          className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-app-base font-medium text-miya-muted hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <div className="w-[32px] h-[32px] rounded-lg bg-cyber-500/10 flex items-center justify-center text-cyber-400 shrink-0">
            <Settings className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </div>
          <span>Settings</span>
        </button>
      </div>

      {/* ── Delete Confirmation Modal ──────────────────────────── */}
      <AnimatePresence>
        {confirmDeleteId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#070c14] border border-white/15 rounded-2xl p-5 max-w-xs w-full shadow-2xl space-y-3"
            >
              <h3 className="text-[20px] font-semibold text-white leading-tight">Delete Conversation?</h3>
              <p className="text-[15px] text-miya-muted leading-relaxed">
                This will permanently remove this conversation and its messages. This cannot be undone.
              </p>
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-3.5 py-1.5 rounded-xl text-[15px] text-miya-muted hover:text-white bg-white/5 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (confirmDeleteId) {
                      onDeleteConversation(confirmDeleteId);
                      setConfirmDeleteId(null);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-[15px] text-white bg-rose-600 hover:bg-rose-500 font-medium"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
