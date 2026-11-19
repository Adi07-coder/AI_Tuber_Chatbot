/**
 * useLive2D Hook
 * Manages the Live2D model lifecycle, expressions, and interactions.
 * Handles React StrictMode double-mount gracefully.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { live2dService, ActionPriority } from '../services/live2dService';
import { getExpressionForMood, getDefaultModelConfig, getMotionForAction } from '../services/expressionManager';
import type { MoodType } from '../types';
import type { Live2DModelConfig, Live2DModelState } from '../types/live2d';

export { ActionPriority };

interface UseLive2DOptions {
  modelConfig?: Live2DModelConfig;
  autoLoad?: boolean;
}

interface UseLive2DReturn {
  state: Live2DModelState;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  loadModel: (config?: Live2DModelConfig) => Promise<void>;
  setMoodExpression: (mood: MoodType, priority?: ActionPriority) => void;
  triggerAction: (action: string, priority?: ActionPriority) => void;
  startTalking: () => void;
  stopTalking: () => void;
  handleMouseMove: (x: number, y: number) => void;
  resetLookAt: () => void;
  handleTap: (x: number, y: number) => void;
  resize: (width: number, height: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoomAndPosition: () => void;
  pan: (dx: number, dy: number) => void;
  setSizeMultiplier: (size: 'small' | 'medium' | 'large') => void;
  zoomLevel: number;
  destroy: () => void;
}

export function useLive2D(options: UseLive2DOptions = {}): UseLive2DReturn {
  const { modelConfig, autoLoad = true } = options;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Track whether this effect cycle has been cancelled (StrictMode cleanup)
  const destroyedRef = useRef(false);

  const [state, setState] = useState<Live2DModelState>({
    isLoaded: false,
    isLoading: false,
    error: null,
    currentExpression: 'idle',
    isSpeaking: false,
    isLipSyncing: false,
  });

  const loadModel = useCallback(
    async (config?: Live2DModelConfig) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        setState(prev => ({ ...prev, error: 'Canvas element not ready' }));
        return;
      }

      setState(prev => ({ ...prev, isLoading: true, error: null }));

      try {
        const modelCfg = config || modelConfig || getDefaultModelConfig();

        // Initialize PIXI app
        await live2dService.init(canvas, canvas.clientWidth, canvas.clientHeight);

        // Abort if the effect was cleaned up while we were awaiting (StrictMode)
        if (destroyedRef.current) {
          live2dService.destroy();
          return;
        }

        // Load the model
        await live2dService.loadModel(modelCfg);

        // Abort again in case cleanup happened during model load
        if (destroyedRef.current) {
          live2dService.destroy();
          return;
        }

        setState(prev => ({
          ...prev,
          isLoaded: true,
          isLoading: false,
          error: null,
        }));
      } catch (error: any) {
        console.error('[useLive2D] Load failed:', error);
        setState(prev => ({
          ...prev,
          isLoaded: false,
          isLoading: false,
          error: error.message || 'Failed to load Live2D model',
        }));
      }
    },
    [modelConfig]
  );

  const setMoodExpression = useCallback((mood: MoodType, priority: ActionPriority = ActionPriority.CONTEXT_REACTION) => {
    const expression = getExpressionForMood(mood);
    live2dService.setExpression(expression, priority);
    setState(prev => ({ ...prev, currentExpression: expression }));
  }, []);

  const triggerAction = useCallback((action: string, priority: ActionPriority = ActionPriority.USER_MANUAL) => {
    const motionGroup = getMotionForAction(action);
    const pixiPriority = priority >= ActionPriority.USER_MANUAL ? 3 : 2;
    const lockDuration = priority >= ActionPriority.USER_MANUAL ? 2500 : 1800;
    live2dService.playMotion(motionGroup, 0, pixiPriority, priority, lockDuration);
  }, []);

  const startTalking = useCallback(() => {
    live2dService.startTalkingAnimation();
    setState(prev => ({ ...prev, isSpeaking: true, isLipSyncing: true }));
  }, []);

  const stopTalking = useCallback(() => {
    live2dService.stopLipSync();
    setState(prev => ({ ...prev, isSpeaking: false, isLipSyncing: false }));
  }, []);

  const handleMouseMove = useCallback((x: number, y: number) => {
    live2dService.lookAt(x, y);
  }, []);

  const resetLookAt = useCallback(() => {
    live2dService.resetLookAt();
  }, []);

  const handleTap = useCallback((x: number, y: number) => {
    live2dService.handleTap(x, y);
  }, []);

  const [zoomLevel, setZoomLevel] = useState<number>(100);

  const resize = useCallback((width: number, height: number) => {
    live2dService.resize(width, height);
  }, []);

  const zoomIn = useCallback(() => {
    live2dService.zoomIn();
    setZoomLevel(live2dService.getZoomLevel());
  }, []);

  const zoomOut = useCallback(() => {
    live2dService.zoomOut();
    setZoomLevel(live2dService.getZoomLevel());
  }, []);

  const resetZoomAndPosition = useCallback(() => {
    live2dService.resetZoomAndPosition();
    setZoomLevel(100);
  }, []);

  const pan = useCallback((dx: number, dy: number) => {
    live2dService.pan(dx, dy);
  }, []);

  const setSizeMultiplier = useCallback((size: 'small' | 'medium' | 'large') => {
    live2dService.setSizeMultiplier(size);
  }, []);

  const destroy = useCallback(() => {
    live2dService.destroy();
    setState({
      isLoaded: false,
      isLoading: false,
      error: null,
      currentExpression: 'idle',
      isSpeaking: false,
      isLipSyncing: false,
    });
  }, []);

  // Auto-load on mount.
  // Uses a single rAF to wait for the canvas element to exist in the DOM,
  // then calls loadModel exactly once. No retry loop — PIXI init should not
  // be retried via requestAnimationFrame as it can exhaust WebGL contexts.
  useEffect(() => {
    if (!autoLoad) return;

    // Reset the cancelled flag for this effect cycle
    destroyedRef.current = false;

    // Single-frame delay so React has committed the DOM and the canvas ref is set
    const rafId = requestAnimationFrame(() => {
      if (destroyedRef.current) return;

      const canvas = canvasRef.current;
      if (!canvas) {
        console.warn('[useLive2D] Canvas ref not available after mount — skipping init');
        return;
      }

      loadModel();
    });

    return () => {
      destroyedRef.current = true;
      cancelAnimationFrame(rafId);
      live2dService.destroy();
    };
  }, [autoLoad, loadModel]);

  return {
    state,
    canvasRef,
    loadModel,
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
    pan,
    setSizeMultiplier,
    zoomLevel,
    destroy,
  };
}
