/**
 * AppLayout.tsx
 * Three-Area Dashboard Arrangement:
 * [LEFT: Icon Rail 56px / Expanded 260px] [CENTRE: Complete Anime Character (Maximum Space)] [RIGHT: Compact Chat 310px]
 *
 * Balanced 18px standard typography & rounded-square icon system.
 * Pure dark/black background focusing entirely on Friday.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const SIDEBAR_STORAGE_KEY = 'friday-sidebar-collapsed';
const CHAT_STORAGE_KEY = 'friday-chat-collapsed';

interface AppLayoutProps {
  sidebar: React.ReactNode;
  avatar: React.ReactNode;
  chat: React.ReactNode;
  topBarCenter?: React.ReactNode;
}

export default function AppLayout({ sidebar, avatar, chat, topBarCenter }: AppLayoutProps) {
  // Default to collapsed (56px icon rail) for maximum character focus
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      return stored === 'true'; // Defaults to false (collapsed) if null or 'false'
    } catch {
      return false;
    }
  });

  const [chatOpen, setChatOpen] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(CHAT_STORAGE_KEY);
      return stored === null ? true : stored !== 'false';
    } catch {
      return true;
    }
  });

  // Mobile breakpoint detection (768px for true phones/small tablets; desktop 3-column preserved at high zoom)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const [chatWidth, setChatWidth] = useState(() => {
    const w = window.innerWidth;
    return Math.min(320, Math.max(260, Math.round(w * 0.28)));
  });

  useEffect(() => {
    const handler = () => {
      const w = window.innerWidth;
      const mobile = w < 768;
      setIsMobile(mobile);
      if (!mobile) setShowMobileSidebar(false);
      setChatWidth(Math.min(320, Math.max(260, Math.round(w * 0.28))));

      // Auto-collapse sidebar rail when viewport is cramped (< 1080px at high zoom)
      // so the anime character always has primary visibility in the center
      if (w < 1080) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  const toggleSidebar = useCallback(() => {
    if (isMobile) {
      setShowMobileSidebar((prev) => !prev);
    } else {
      setSidebarOpen((prev) => {
        const next = !prev;
        try { localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next)); } catch { }
        return next;
      });
    }
  }, [isMobile]);

  const closeSidebar = useCallback(() => {
    if (isMobile) {
      setShowMobileSidebar(false);
    } else {
      setSidebarOpen(false);
      try { localStorage.setItem(SIDEBAR_STORAGE_KEY, 'false'); } catch { }
    }
  }, [isMobile]);

  const openSidebar = useCallback(() => {
    if (isMobile) {
      setShowMobileSidebar(true);
    } else {
      setSidebarOpen(true);
      try { localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true'); } catch { }
    }
  }, [isMobile]);

  const toggleChat = useCallback(() => {
    setChatOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem(CHAT_STORAGE_KEY, String(next)); } catch { }
      return next;
    });
  }, []);

  // Keyboard navigation support (Ctrl+B / Cmd+B to toggle sidebar, Escape to close)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === 'Escape') {
        if (showMobileSidebar) {
          setShowMobileSidebar(false);
        } else if (sidebarOpen) {
          closeSidebar();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSidebar, closeSidebar, showMobileSidebar, sidebarOpen]);

  // Clone sidebar element to inject isCollapsed, onCollapse, and onExpand
  const renderedSidebar = React.isValidElement(sidebar)
    ? React.cloneElement(sidebar as React.ReactElement<any>, {
      isCollapsed: !sidebarOpen && !isMobile,
      onCollapse: closeSidebar,
      onExpand: openSidebar,
    })
    : sidebar;

  return (
    <div className="h-full w-full flex overflow-hidden bg-black relative text-miya-text">
      {/* ── 1. DESKTOP ICON RAIL (56px) / EXPANDED SIDEBAR (260px) ───── */}
      {!isMobile && (
        <motion.aside
          key="desktop-sidebar-container"
          animate={{ width: sidebarOpen ? 260 : 56 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="h-full shrink-0 overflow-hidden border-r border-white/5 bg-black z-20 flex flex-col"
        >
          <div className={`h-full overflow-hidden flex flex-col ${sidebarOpen ? 'w-[260px]' : 'w-[56px]'}`}>
            {renderedSidebar}
          </div>
        </motion.aside>
      )}

      {/* ── MOBILE BOTTOM-SHEET DRAWER ──────────────────────────────── */}
      {isMobile && (
        <AnimatePresence>
          {showMobileSidebar && (
            <>
              {/* Backdrop */}
              <motion.div
                key="mobile-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowMobileSidebar(false)}
                className="fixed inset-0 bg-black/70 z-40 backdrop-blur-sm"
              />
              {/* Bottom Sheet Drawer */}
              <motion.aside
                key="mobile-bottom-sheet"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 280 }}
                className="fixed inset-x-0 bottom-0 max-h-[85vh] h-[80vh] rounded-t-2xl z-50 overflow-hidden shadow-2xl border-t border-white/10 bg-[#070c14] backdrop-blur-2xl flex flex-col"
              >
                {/* Drag / pull handle indicator */}
                <div
                  className="w-full pt-3 pb-1 flex justify-center shrink-0 cursor-pointer"
                  onClick={() => setShowMobileSidebar(false)}
                >
                  <div className="w-12 h-1.5 rounded-full bg-white/20 hover:bg-white/40 transition-colors" />
                </div>
                <div className="flex-1 overflow-hidden">
                  {renderedSidebar}
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      )}

      {/* ── MAIN WORKSPACE (CENTRE AVATAR + COMPACT CHAT) ───────────── */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Mobile top navigation header */}
        {isMobile && (
          <div className="h-11 flex items-center justify-between px-3 shrink-0 border-b border-white/5 bg-black/90 z-30">
            <button
              onClick={toggleSidebar}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-miya-muted hover:text-white cursor-pointer"
              aria-label="Toggle navigation"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            {topBarCenter ? (
              topBarCenter
            ) : (
              <span className="text-[17px] font-semibold tracking-widest uppercase text-cyber-300">
                Friday
              </span>
            )}
            <div className="w-8" />
          </div>
        )}

        {/* ── DESKTOP: CENTRE AVATAR (MAX SPACE) + COMPACT RIGHT CHAT (310px) ── */}
        {!isMobile ? (
          <div className="flex-1 flex min-h-0 overflow-hidden relative">
            {/* CENTRE: Anime Character (Highest Visual Priority, Maximum Space) */}
            <main className="flex-1 flex flex-col min-w-[280px] h-full overflow-hidden relative">
              {/* Minimal Top Header (44px high, rounded-square icon controls, 22px icons) */}
              <div className="h-11 shrink-0 flex items-center justify-between px-3 border-b border-white/5 bg-black/80 backdrop-blur-sm z-20">
                <button
                  onClick={toggleSidebar}
                  className="w-[38px] h-[38px] rounded-xl glass glass-hover flex items-center justify-center cursor-pointer text-miya-muted hover:text-teal-300 transition-colors shadow-sm"
                  title={sidebarOpen ? 'Collapse sidebar (Ctrl+B)' : 'Expand sidebar (Ctrl+B)'}
                  aria-label="Toggle Navigation Sidebar"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <line x1="9" y1="3" x2="9" y2="21" />
                  </svg>
                </button>

                {topBarCenter ? (
                  topBarCenter
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="text-app-lg font-bold tracking-[0.2em] text-white/95 uppercase">
                      FRIDAY
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
                  </div>
                )}

                <button
                  onClick={toggleChat}
                  className="w-[38px] h-[38px] rounded-xl glass glass-hover flex items-center justify-center cursor-pointer text-miya-muted hover:text-teal-300 transition-colors shadow-sm"
                  title={chatOpen ? 'Hide chat' : 'Show chat'}
                  aria-label="Toggle Chat Panel"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <line x1="15" y1="3" x2="15" y2="21" />
                  </svg>
                </button>
              </div>

              {/* Complete Anime Character Viewport (Maximum Screen Width & Height) */}
              <div className="flex-1 w-full h-full min-h-0 relative overflow-hidden">
                {avatar}
              </div>
            </main>

            {/* RIGHT: Compact Chat Interface (Flexible 260-320px) */}
            <AnimatePresence initial={false}>
              {chatOpen && (
                <motion.aside
                  key="chat-panel"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: chatWidth, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                  className="h-full shrink-0 overflow-hidden z-10 border-l border-white/5 bg-black/95 backdrop-blur-md flex flex-col"
                >
                  <div style={{ width: chatWidth }} className="h-full overflow-hidden flex flex-col">
                    {chat}
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>
          </div>
        ) : (
          /* ── MOBILE: Dedicated Character Top + Conversation Bottom ─────── */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Avatar Section */}
            <div className="shrink-0 h-[45vh] max-h-[420px] min-h-[260px] overflow-hidden border-b border-white/5 flex items-center justify-center relative bg-black">
              {avatar}
            </div>
            {/* Conversation Area */}
            <div className="flex-1 min-h-0 overflow-hidden bg-black/95">
              {chat}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
