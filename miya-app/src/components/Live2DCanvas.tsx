/**
 * Live2DCanvas Component
 * Permanently centres the Live2D anime character.
 * Supports mouse eye-tracking, tap/click interactions, contextual smart gestures,
 * and manual action controls (Wave, Smile, Laugh, Think, Idle).
 */

import { useEffect, useCallback, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Hand, Smile, Laugh, Brain, Heart, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { useLive2D, ActionPriority } from '../hooks/useLive2D';
import type { MoodType } from '../types';
import MiyaAvatar from './MiyaAvatar';

interface Live2DCanvasProps {
  mood: MoodType;
  isTyping: boolean;
  isSpeaking: boolean;
  action?: string;
  width?: number;
  height?: number;
  avatarSize?: 'small' | 'medium' | 'large';
  avatarVisible?: boolean;
  onModelLoaded?: () => void;
  onModelError?: (error: string) => void;
  onActionTriggered?: (action: string) => void;
}

export default function Live2DCanvas({
  mood,
  isTyping,
  isSpeaking,
  action,
  avatarSize = 'medium',
  avatarVisible = true,
  onModelLoaded,
  onModelError,
  onActionTriggered,
}: Live2DCanvasProps) {
  const {
    state,
    canvasRef,
    setMoodExpression,
    triggerAction,
    startTalking,
    stopTalking,
    handleMouseMove,
    resetLookAt,
    handleTap,
    resize,
    zoomIn,
    zoomOut,
    resetZoomAndPosition,
    setSizeMultiplier,
    zoomLevel,
  } = useLive2D({ autoLoad: true });

  const containerRef = useRef<HTMLDivElement>(null);
  const [clickReaction, setClickReaction] = useState<{ x: number; y: number } | null>(null);

  // Sync avatar size multiplier
  useEffect(() => {
    setSizeMultiplier(avatarSize);
  }, [avatarSize, setSizeMultiplier]);

  // Sync mood to expression
  useEffect(() => {
    if (state.isLoaded) {
      setMoodExpression(mood, ActionPriority.CONTEXT_REACTION);
    }
  }, [mood, state.isLoaded, setMoodExpression]);

  // Handle external contextual action triggers
  useEffect(() => {
    if (action && state.isLoaded) {
      triggerAction(action, ActionPriority.CONTEXT_REACTION);
    }
  }, [action, state.isLoaded, triggerAction]);

  // Handle talking animation (strictly synchronize mouth movement to actual speech, not silent thinking)
  useEffect(() => {
    if (!state.isLoaded) return;

    if (isSpeaking) {
      startTalking();
    } else {
      stopTalking();
    }
  }, [isSpeaking, state.isLoaded, startTalking, stopTalking]);

  // Notify parent of model state changes
  useEffect(() => {
    if (state.isLoaded) onModelLoaded?.();
    if (state.error) onModelError?.(state.error);
  }, [state.isLoaded, state.error, onModelLoaded, onModelError]);

  // Mouse tracking for natural eye follow
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!state.isLoaded || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      handleMouseMove(x, y);
    },
    [state.isLoaded, handleMouseMove]
  );

  // Click & tap interaction
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Tap on live2d model
      if (state.isLoaded) {
        handleTap(x, y);
      }

      // Trigger visual heart ripple
      setClickReaction({ x, y });
      setTimeout(() => setClickReaction(null), 800);

      // Play a friendly gesture with USER_MANUAL priority
      triggerAction('happy', ActionPriority.USER_MANUAL);
    },
    [state.isLoaded, handleTap, triggerAction]
  );

  // Manual action handler from UI pills
  const handleManualAction = (act: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    triggerAction(act, ActionPriority.USER_MANUAL);
    onActionTriggered?.(act);
  };

  // Resize observer
  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          resize(w, h);
        }
      }
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [resize]);

  return (
    <div className="group relative w-full h-full select-none overflow-hidden flex items-center justify-center">
      {/* ── Main Canvas Viewport (100% Full Display Area — Maximum Visual Priority) ── */}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full flex items-center justify-center cursor-pointer overflow-hidden"
        onPointerMove={handlePointerMove}
        onPointerLeave={resetLookAt}
        onClick={handleClick}
      >
        {/* Live2D WebGL Canvas (Full Resolution & High-DPI Auto-Sized) */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{
            opacity: state.isLoaded && avatarVisible ? 1 : 0,
            transition: 'opacity 0.4s ease-in-out',
            pointerEvents: avatarVisible ? 'auto' : 'none',
          }}
        />

        {!avatarVisible && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 z-20 pointer-events-none">
            <div className="glass px-4 py-2 rounded-xl border border-white/10 text-miya-muted text-[15px]">
              Avatar hidden in settings
            </div>
          </div>
        )}

        {/* Floating Zoom, Framing & Reset Controls (Rounded Square design - 18px standard) */}
        <div
          className="absolute top-4 right-4 z-30 flex items-center gap-1 p-1 rounded-xl bg-black/75 border border-white/15 backdrop-blur-md shadow-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={zoomOut}
            className="w-[36px] h-[36px] rounded-lg flex items-center justify-center text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Zoom Out Character (-)"
            aria-label="Zoom Out"
          >
            <ZoomOut className="w-[18px] h-[18px]" />
          </button>
          <span className="text-[14px] font-mono font-medium text-white px-1.5 select-none tabular-nums">
            {zoomLevel}%
          </span>
          <button
            onClick={zoomIn}
            className="w-[36px] h-[36px] rounded-lg flex items-center justify-center text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Zoom In Character (+)"
            aria-label="Zoom In"
          >
            <ZoomIn className="w-[18px] h-[18px]" />
          </button>
          <div className="w-[1px] h-4 bg-white/15 mx-0.5" />
          <button
            onClick={resetZoomAndPosition}
            className="w-[36px] h-[36px] rounded-lg flex items-center justify-center text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Reset Framing & Character Size"
            aria-label="Reset Framing"
          >
            <RotateCcw className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Loading Spinner */}
        <AnimatePresence>
          {state.isLoading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex flex-col items-center justify-center"
            >
              <div className="relative w-14 h-14">
                <div className="absolute inset-0 rounded-full border-2 border-cyber-500/20" />
                <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-teal-400 animate-spin" />
              </div>
              <p className="mt-3 text-xs text-miya-muted/80 font-medium">Preparing Friday...</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Fallback to SVG Avatar (Smoothly centred) */}
        <AnimatePresence>
          {!state.isLoading && !state.isLoaded && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <MiyaAvatar
                mood={mood}
                isTyping={isTyping}
                isSpeaking={isSpeaking}
                size={340}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Click Heart Ripple */}
        <AnimatePresence>
          {clickReaction && (
            <motion.div
              initial={{ opacity: 1, scale: 0.5 }}
              animate={{ opacity: 0, scale: 1.8, y: -30 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              style={{ left: clickReaction.x - 12, top: clickReaction.y - 12 }}
              className="absolute pointer-events-none z-30 text-rose-400"
            >
              <Heart className="w-6 h-6 fill-rose-400 drop-shadow-lg" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Interactive Character Action Controls (Floating Overlay, Rounded-Square containers - 18px standard) ── */}
      <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-auto">
        <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-black/80 border border-white/15 backdrop-blur-md shadow-2xl">
          <button
            onClick={(e) => handleManualAction('wave', e)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[16px] font-medium text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Wave Greeting"
          >
            <Hand className="w-[18px] h-[18px] text-teal-400" />
            <span>Wave</span>
          </button>

          <button
            onClick={(e) => handleManualAction('smile', e)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[16px] font-medium text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Smile"
          >
            <Smile className="w-[18px] h-[18px] text-yellow-400" />
            <span>Smile</span>
          </button>

          <button
            onClick={(e) => handleManualAction('laugh', e)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[16px] font-medium text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Laugh"
          >
            <Laugh className="w-[18px] h-[18px] text-pink-400" />
            <span>Laugh</span>
          </button>

          <button
            onClick={(e) => handleManualAction('thinking', e)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[16px] font-medium text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Think"
          >
            <Brain className="w-[18px] h-[18px] text-cyber-400" />
            <span>Think</span>
          </button>

          <button
            onClick={(e) => handleManualAction('idle', e)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[16px] font-medium text-miya-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Idle"
          >
            <Sparkles className="w-[18px] h-[18px] text-cyan-400" />
            <span>Idle</span>
          </button>
        </div>
      </div>
    </div>
  );
}
