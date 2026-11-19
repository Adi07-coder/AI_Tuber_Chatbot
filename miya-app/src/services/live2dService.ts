/**
 * Live2D Model Service
 * Handles loading, rendering, and controlling Live2D Cubism models
 * using pixi.js and pixi-live2d-display.
 */

import * as PIXI from 'pixi.js';
// Use the Cubism 4-only build (avoids "Could not find Cubism 2 runtime" error)
import { Live2DModel, MotionPreloadStrategy } from 'pixi-live2d-display/cubism4';
import type { Live2DModelConfig, Live2DExpressionParams } from '../types/live2d';
import type { AvatarExpression } from '../types';

// Register Live2D with PIXI - use any to bypass version mismatch between pixi.js v7 and pixi-live2d-display
Live2DModel.registerTicker(PIXI.Ticker as any);

// Polyfills for pixi-live2d-display compatibility with PixiJS v7 EventBoundary
if (typeof (PIXI.DisplayObject.prototype as any).isInteractive !== 'function') {
  (PIXI.DisplayObject.prototype as any).isInteractive = function () {
    return false;
  };
}
if (typeof (Object.prototype as any).isInteractive !== 'function') {
  Object.defineProperty(Object.prototype, 'isInteractive', {
    value: function () {
      return false;
    },
    writable: true,
    configurable: true,
  });
}

// Silence Pixi deprecation warnings triggered by third-party plugins
// (pixi-live2d-display accessing plugins.interaction).
// PIXI.utils.deprecation may be a getter-only property, so we must use
// Object.defineProperty to override it — direct assignment throws TypeError.
try {
  if (PIXI.utils && typeof (PIXI.utils as any).deprecation !== 'undefined') {
    Object.defineProperty(PIXI.utils, 'deprecation', {
      value: () => { },
      writable: true,
      configurable: true,
    });
  }
} catch {
  // If the property is completely non-configurable, suppress silently
}

import { FACE_MOTION_MAP } from './expressionManager';

/**
 * Action Priority Levels (Highest to Lowest)
 * 1. EMERGENCY: Safety stops, immediate cancellation
 * 2. USER_MANUAL: Wave, Smile, Laugh, Think, Tap (user-triggered gestures)
 * 3. SPEAKING: Active voice playback and speech lip-sync
 * 4. CONTEXT_REACTION: Contextual reactions from LLM/chat
 * 5. LISTENING_THINKING: User is speaking, AI is thinking
 * 6. IDLE: Natural breathing and default posture
 */
export const ActionPriority = {
  IDLE: 1,
  LISTENING_THINKING: 2,
  CONTEXT_REACTION: 3,
  SPEAKING: 4,
  USER_MANUAL: 5,
  EMERGENCY: 6,
} as const;

export type ActionPriority = (typeof ActionPriority)[keyof typeof ActionPriority];

export class Live2DService {
  private app: PIXI.Application | null = null;
  private model: Live2DModel | null = null;
  private config: Live2DModelConfig | null = null;
  private lipSyncInterval: number | null = null;
  private analyser: AnalyserNode | null = null;
  private sharedAudioCtx: AudioContext | null = null;

  // ── Priority & Coordination State ──────────────────────────────
  private currentPriority: ActionPriority = ActionPriority.IDLE;
  private actionLockUntil: number = 0;

  // ── Smooth Gaze Tracking & LookAt Lerp ──────────────────────────
  private targetFocusX: number = 0;
  private targetFocusY: number = 0;
  private currentFocusX: number = 0;
  private currentFocusY: number = 0;
  private lastLookAtTime: number = 0;

  // ── Smooth Mouth & Lip-Sync Damping ────────────────────────────
  private currentMouthOpenness: number = 0;
  private targetMouthOpenness: number = 0;
  private isTalkingAnimating: boolean = false;
  private talkTime: number = 0;

  // ── Continuous Animation Ticker ────────────────────────────────
  private smoothLoopId: number | null = null;

  // ── Character Framing, Auto-Fit Scaling & Zoom Controls ────────
  private userZoom: number = 1.0;
  private sizeMultiplier: number = 1.0;
  private userOffsetX: number = 0;
  private userOffsetY: number = 0;
  private baseScale: number = 0.22;
  private currentCanvasWidth: number = 800;
  private currentCanvasHeight: number = 800;

  /**
   * Set global size multiplier from settings ('small' | 'medium' | 'large')
   */
  setSizeMultiplier(size: 'small' | 'medium' | 'large'): void {
    const multipliers: Record<string, number> = {
      small: 0.8,
      medium: 1.0,
      large: 1.25,
    };
    this.sizeMultiplier = multipliers[size] || 1.0;
    if (this.currentCanvasWidth > 0 && this.currentCanvasHeight > 0) {
      this.updateModelTransform(this.currentCanvasWidth, this.currentCanvasHeight);
    }
  }

  /**
   * Initialize the PIXI application and attach to a canvas element
   */
  async init(canvas: HTMLCanvasElement, width: number, height: number): Promise<void> {
    if (this.app) {
      this.destroy();
    }

    // Ensure non-zero dimensions — fallback to 800×800 to prevent WebGL errors
    const w = width > 0 ? width : 800;
    const h = height > 0 ? height : 800;

    // Explicitly set canvas dimensions BEFORE creating the PIXI Application.
    // Without this, the WebGL context may report 0 for MAX_TEXTURE_IMAGE_UNITS
    // which causes checkMaxIfStatementsInShader to throw.
    canvas.width = w * (window.devicePixelRatio || 1);
    canvas.height = h * (window.devicePixelRatio || 1);

    try {
      this.app = new PIXI.Application({
        view: canvas,
        width: w,
        height: h,
        backgroundAlpha: 0,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
        // Request WebGL2 — needed for 32-bit index buffers used by Cubism 4 models.
        // Falls back to WebGL1 automatically if unavailable.
        preferWebGLVersion: 2,
        powerPreference: 'high-performance',
      } as any);  // `as any` because preferWebGLVersion is a valid v7 option but not in all type defs
    } catch (error) {
      // If PIXI.Application constructor fails (e.g. WebGL context error),
      // ensure this.app is null so loadModel won't try to use a broken app.
      this.app = null;
      throw error;
    }

    // Log the WebGL version that was actually obtained
    const gl = (this.app.renderer as any).gl as WebGLRenderingContext | undefined;
    if (gl) {
      const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      console.log(`[Live2D] Renderer created — WebGL${isWebGL2 ? '2' : '1'}`);
      if (!isWebGL2) {
        console.warn(
          '[Live2D] WebGL2 not available — 32-bit index buffers may not be supported. ' +
          'Check chrome://gpu or update your GPU driver.'
        );
      }
    }

    // Cleanly neutralize Pixi's internal EventSystem to prevent v7/v6 mismatch and null-pointer errors.
    // Live2D interaction (eye-tracking mouse look, tap) is handled cleanly via React pointer events in Live2DCanvas.
    const renderer = (this.app.renderer as any);
    if (renderer?.events) {
      try {
        renderer.events.features = {
          move: false,
          globalMove: false,
          click: false,
          wheel: false,
        };
        if (typeof renderer.events.removeEvents === 'function') {
          renderer.events.removeEvents();
        }
        renderer.events.setTargetElement = () => { };
        renderer.events.addEvents = () => { };
        renderer.events.onPointerMove = () => { };
        renderer.events.onPointerDown = () => { };
        renderer.events.onPointerUp = () => { };
        renderer.events.onPointerOverOut = () => { };
        renderer.events.onWheel = () => { };
      } catch (err) {
        console.warn('[Live2D] Note on disabling Pixi events:', err);
      }
    }

    if (this.app.stage) {
      (this.app.stage as any).eventMode = 'none';
    }
  }

  /**
   * Load a Live2D model from configuration
   */
  async loadModel(config: Live2DModelConfig): Promise<void> {
    if (!this.app || !this.app.renderer) {
      throw new Error('PIXI app not initialized. Call init() first.');
    }

    this.config = config;

    try {
      // Remove existing model
      if (this.model) {
        this.app.stage.removeChild(this.model as any);
        this.model.destroy();
        this.model = null;
      }

      // Load new model
      this.model = await Live2DModel.from(config.modelPath, {
        motionPreload: MotionPreloadStrategy.IDLE,
        autoInteract: false,
      });

      // Guard: the app may have been destroyed while model was loading (StrictMode)
      if (!this.app || !this.app.renderer) {
        this.model.destroy();
        this.model = null;
        throw new Error('PIXI app was destroyed during model loading.');
      }

      // Configure model transforms with responsive auto-fit scaling
      const viewW = this.app.renderer.width / (window.devicePixelRatio || 1);
      const viewH = this.app.renderer.height / (window.devicePixelRatio || 1);
      this.currentCanvasWidth = viewW;
      this.currentCanvasHeight = viewH;
      this.updateModelTransform(viewW, viewH);

      // Enable auto-update
      this.model.autoUpdate = true;

      // Disable Pixi internal event system on model to prevent EventBoundary hit-testing errors
      (this.model as any).eventMode = 'none';

      // Add to stage
      this.app.stage.addChild(this.model as any);

      // Initialize default focus coordinates to center
      const defaultX = (this.app.renderer.width / (window.devicePixelRatio || 1)) / 2;
      const defaultY = (this.app.renderer.height / (window.devicePixelRatio || 1)) / 2;
      this.targetFocusX = defaultX;
      this.targetFocusY = defaultY;
      this.currentFocusX = defaultX;
      this.currentFocusY = defaultY;

      // Start continuous smooth animation ticker
      this.startSmoothLoop();

      // Start idle animation with base IDLE priority
      this.playMotion('Idle', 0, 1, ActionPriority.IDLE, 0);

      console.log('[Live2D] Model loaded successfully:', config.modelPath);
    } catch (error) {
      console.error('[Live2D] Failed to load model:', error);
      throw error;
    }
  }

  /**
   * Continuous ticker loop for smooth gaze interpolation, mouth easing,
   * natural speech movement, and priority expiration.
   */
  private startSmoothLoop(): void {
    if (this.smoothLoopId) return;

    const loop = () => {
      if (this.model && this.app && this.app.renderer) {
        const now = Date.now();

        // 1. Smooth gaze / eye-tracking lerp
        // If mouse hasn't moved for > 2.5s, gently drift back to center
        if (now - this.lastLookAtTime > 2500) {
          const centerX = (this.app.renderer.width / (window.devicePixelRatio || 1)) / 2;
          const centerY = (this.app.renderer.height / (window.devicePixelRatio || 1)) / 2;
          this.targetFocusX = centerX;
          this.targetFocusY = centerY;
        }

        const dx = this.targetFocusX - this.currentFocusX;
        const dy = this.targetFocusY - this.currentFocusY;
        if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
          // Smooth easing factor (0.08 produces silky smooth natural head/eye tracking)
          this.currentFocusX += dx * 0.08;
          this.currentFocusY += dy * 0.08;
          try {
            this.model.focus(this.currentFocusX, this.currentFocusY);
          } catch { }
        }

        // 2. Natural speaking mouth animation with harmonic variation
        if (this.isTalkingAnimating) {
          this.talkTime += 0.09;
          // Sine combination simulates organic conversational syllables
          this.targetMouthOpenness =
            0.2 + 0.5 * Math.abs(Math.sin(this.talkTime * 1.6) * Math.cos(this.talkTime * 0.8));
        }

        // 3. Smooth mouth openness damping (linear interpolation ~0.28)
        const dMouth = this.targetMouthOpenness - this.currentMouthOpenness;
        if (Math.abs(dMouth) > 0.005) {
          this.currentMouthOpenness += dMouth * 0.28;
          this.applyMouthParam(this.currentMouthOpenness);
        } else if (this.currentMouthOpenness !== this.targetMouthOpenness) {
          this.currentMouthOpenness = this.targetMouthOpenness;
          this.applyMouthParam(this.currentMouthOpenness);
        }

        // 4. Check priority expiry: release lock when duration expires
        if (now >= this.actionLockUntil) {
          if (
            this.currentPriority === ActionPriority.USER_MANUAL ||
            this.currentPriority === ActionPriority.CONTEXT_REACTION
          ) {
            this.currentPriority = this.isTalkingAnimating ? ActionPriority.SPEAKING : ActionPriority.IDLE;
          }
        }
      }

      this.smoothLoopId = requestAnimationFrame(loop);
    };

    this.smoothLoopId = requestAnimationFrame(loop);
  }

  /**
   * Action priority guard: checks whether an incoming action can play.
   */
  canTriggerAction(priority: ActionPriority): boolean {
    if (priority === ActionPriority.EMERGENCY) return true;
    const now = Date.now();
    if (now < this.actionLockUntil && priority < this.currentPriority) {
      // Lower priority action blocked by active lock
      return false;
    }
    return true;
  }

  /**
   * Set expression based on mood/avatar expression.
   * Smoothly validates against priority to avoid contradictory snaps during speech.
   */
  setExpression(
    expression: AvatarExpression,
    actionPriority: ActionPriority = ActionPriority.CONTEXT_REACTION
  ): void {
    if (!this.model || !this.config) return;
    if (!this.canTriggerAction(actionPriority)) return;

    // Retain suitable smiling or attentive state during speech:
    // prevent contradictory emotional snaps (like sudden anger/pout while speaking pleasantly)
    let targetExpression = expression;
    if (this.currentPriority === ActionPriority.SPEAKING && (expression === 'pouty' || expression === 'worried')) {
      targetExpression = 'happy';
    }

    const expressionConfig = this.config.expressions[targetExpression];
    if (!expressionConfig) {
      console.warn(`[Live2D] No expression config for: ${targetExpression}`);
      return;
    }

    // Play body motion with coordinated priority
    if (expressionConfig.motion) {
      this.playRandomMotion(expressionConfig.motion, 2, actionPriority, 2000);
    }

    // Also play corresponding face motion
    const faceGroup = FACE_MOTION_MAP[targetExpression];
    if (faceGroup && faceGroup !== expressionConfig.motion) {
      this.playRandomMotion(faceGroup, 1, actionPriority, 2000);
    }

    this.applyExpressionParams(expressionConfig);
  }

  /**
   * Play a random motion from a motion group with priority coordination
   */
  playRandomMotion(
    group: string,
    pixiPriority: number = 2,
    actionPriority: ActionPriority = ActionPriority.CONTEXT_REACTION,
    lockDurationMs: number = 2000
  ): void {
    if (!this.model) return;
    if (!this.canTriggerAction(actionPriority)) return;

    this.currentPriority = actionPriority;
    this.actionLockUntil = Date.now() + lockDurationMs;

    try {
      this.model.motion(group, undefined, pixiPriority);
    } catch (e) {
      console.warn(`[Live2D] Motion group not available: ${group}`);
    }
  }

  /**
   * Apply expression parameters to the model
   */
  private applyExpressionParams(params: Live2DExpressionParams): void {
    if (!this.model) return;

    if (params.expressionFile) {
      try {
        this.model.expression(params.expressionFile);
      } catch (e) {
        console.warn('[Live2D] Expression file not found:', params.expressionFile);
      }
    }

    if (params.params) {
      const coreModel = (this.model as any).internalModel?.coreModel;
      if (coreModel) {
        for (const [paramId, value] of Object.entries(params.params)) {
          try {
            const paramIndex = coreModel.getParameterIndex(paramId);
            if (paramIndex >= 0) {
              coreModel.setParameterValueByIndex(paramIndex, value);
            }
          } catch { }
        }
      }
    }

    // Note: motions are handled in setExpression with priority management
  }

  /**
   * Play a specific motion with explicit priority and lock duration
   */
  playMotion(
    group: string,
    index: number = 0,
    pixiPriority: number = 2,
    actionPriority: ActionPriority = ActionPriority.CONTEXT_REACTION,
    lockDurationMs: number = 2200
  ): void {
    if (!this.model) return;
    if (!this.canTriggerAction(actionPriority)) return;

    this.currentPriority = actionPriority;
    this.actionLockUntil = Date.now() + lockDurationMs;

    try {
      this.model.motion(group, index, pixiPriority);
    } catch (e) {
      console.warn(`[Live2D] Motion not available: ${group}[${index}]`);
    }
  }

  /**
   * Start lip sync from audio analyser data with smoothed damping
   */
  startLipSync(audioContext: AudioContext, source: MediaElementAudioSourceNode | MediaStreamAudioSourceNode): void {
    this.currentPriority = ActionPriority.SPEAKING;
    this.analyser = audioContext.createAnalyser();
    this.analyser.fftSize = 256;
    source.connect(this.analyser);
    try {
      this.analyser.connect(audioContext.destination);
    } catch { }

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    const updateLipSync = () => {
      if (!this.analyser || !this.model) return;

      this.analyser.getByteFrequencyData(dataArray);

      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const volume = Math.min(1, sum / dataArray.length / 128);

      // Feed volume to smooth damping target
      this.setMouthOpenness(volume);

      this.lipSyncInterval = requestAnimationFrame(updateLipSync);
    };

    updateLipSync();
  }

  /**
   * Directly attach HTMLAudioElement to Web Audio API for real-time amplitude lip-sync
   */
  attachAudioElement(audio: HTMLAudioElement): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        this.startTalkingAnimation();
        return;
      }

      if (!this.sharedAudioCtx) {
        this.sharedAudioCtx = new AudioCtx();
      }
      if (this.sharedAudioCtx.state === 'suspended') {
        this.sharedAudioCtx.resume();
      }

      // Check if this audio element already has a source node (browsers only allow 1 per element)
      let sourceNode = (audio as any).__live2d_sourceNode;
      if (!sourceNode) {
        sourceNode = this.sharedAudioCtx.createMediaElementSource(audio);
        (audio as any).__live2d_sourceNode = sourceNode;
      }

      this.startLipSync(this.sharedAudioCtx, sourceNode);
    } catch (e) {
      console.warn('[Live2D] Web Audio analyser attach fallback to harmonic animation:', e);
      this.startTalkingAnimation();
    }
  }

  /**
   * Set target mouth openness with smooth damping
   */
  setMouthOpenness(value: number): void {
    this.targetMouthOpenness = Math.max(0, Math.min(1, value));
  }

  /**
   * Internal helper to write mouth parameter to Live2D core model
   */
  private applyMouthParam(value: number): void {
    if (!this.model) return;

    const coreModel = (this.model as any).internalModel?.coreModel;
    if (coreModel) {
      const mouthParams = ['ParamMouthOpenY', 'PARAM_MOUTH_OPEN_Y', 'ParamMouthForm'];
      for (const paramId of mouthParams) {
        try {
          const idx = coreModel.getParameterIndex(paramId);
          if (idx >= 0) {
            coreModel.setParameterValueByIndex(idx, value);
            break;
          }
        } catch { }
      }
    }
  }

  /**
   * Stop lip sync and smoothly close mouth
   */
  stopLipSync(): void {
    if (this.lipSyncInterval) {
      cancelAnimationFrame(this.lipSyncInterval);
      this.lipSyncInterval = null;
    }
    this.analyser = null;
    this.isTalkingAnimating = false;
    this.targetMouthOpenness = 0;

    if (this.currentPriority === ActionPriority.SPEAKING) {
      this.currentPriority = ActionPriority.IDLE;
    }
  }

  /**
   * Simulate smooth talking animation with natural harmonic mouth undulation
   */
  startTalkingAnimation(): void {
    // If audio-based lip sync is actively running via analyser, do not overwrite it
    if (this.analyser && this.lipSyncInterval) {
      return;
    }
    this.stopLipSync();
    this.currentPriority = ActionPriority.SPEAKING;
    this.isTalkingAnimating = true;
    this.talkTime = 0;
  }

  /**
   * Set target point for smooth mouse eye and head tracking
   */
  lookAt(x: number, y: number): void {
    this.targetFocusX = x;
    this.targetFocusY = y;
    this.lastLookAtTime = Date.now();
  }

  /**
   * Reset gaze smoothly back to centre forward view
   */
  resetLookAt(): void {
    if (this.app && this.app.renderer) {
      this.targetFocusX = (this.app.renderer.width / (window.devicePixelRatio || 1)) / 2;
      this.targetFocusY = (this.app.renderer.height / (window.devicePixelRatio || 1)) / 2;
      this.lastLookAtTime = 0;
    }
  }

  /**
   * Handle pointer tap on the model with manual action priority
   */
  handleTap(x: number, y: number): void {
    if (!this.model) return;
    this.currentPriority = ActionPriority.USER_MANUAL;
    this.actionLockUntil = Date.now() + 2500;
    this.model.tap(x, y);
  }

  /**
   * Resize the canvas and dynamically auto-fit the character
   */
  resize(width: number, height: number): void {
    if (!this.app || !this.app.renderer) return;
    this.app.renderer.resize(width, height);
    this.currentCanvasWidth = width;
    this.currentCanvasHeight = height;
    this.updateModelTransform(width, height);
  }

  /**
   * Calculate responsive auto-fitting transform so that the entire Live2D character
   * (head, hair, shoulders, both arms, hands, fingers, and torso) is fully visible
   * with generous margins, never artificially cropped or distorted.
   */
  updateModelTransform(width: number, height: number): void {
    if (!this.model) return;

    // Determine raw model dimensions
    const internal = (this.model as any).internalModel;
    const rawW = internal?.width || (this.model.width > 0 ? this.model.width : 2048);
    const rawH = internal?.height || (this.model.height > 0 ? this.model.height : 2400);

    // Compute responsive scale factor:
    // 92% width margin allows wide hand gestures without clipping.
    // 96% height margin provides headroom above hair and hand/hip clearance below.
    const fitScaleX = (width * 0.92) / rawW;
    const fitScaleY = (height * 0.96) / rawH;
    this.baseScale = Math.min(fitScaleX, fitScaleY);

    const finalScale = this.baseScale * this.userZoom * this.sizeMultiplier;
    this.model.scale.set(finalScale);

    // Optical anchor (0.5, 0.46) places the model's full upper body, arms and hands in natural view
    this.model.anchor.set(0.5, 0.46);

    this.model.x = width / 2 + this.userOffsetX;
    this.model.y = height / 2 + this.userOffsetY;
  }

  /**
   * Zoom In character by 10%
   */
  zoomIn(): void {
    this.userZoom = Math.min(+(this.userZoom + 0.1).toFixed(2), 1.8);
    this.updateModelTransform(this.currentCanvasWidth, this.currentCanvasHeight);
  }

  /**
   * Zoom Out character by 10%
   */
  zoomOut(): void {
    this.userZoom = Math.max(+(this.userZoom - 0.1).toFixed(2), 0.5);
    this.updateModelTransform(this.currentCanvasWidth, this.currentCanvasHeight);
  }

  /**
   * Reset zoom and position to default auto-fit
   */
  resetZoomAndPosition(): void {
    this.userZoom = 1.0;
    this.userOffsetX = 0;
    this.userOffsetY = 0;
    this.updateModelTransform(this.currentCanvasWidth, this.currentCanvasHeight);
  }

  /**
   * Pan / reposition character
   */
  pan(dx: number, dy: number): void {
    this.userOffsetX += dx;
    this.userOffsetY += dy;
    this.updateModelTransform(this.currentCanvasWidth, this.currentCanvasHeight);
  }

  /**
   * Get current zoom percentage
   */
  getZoomLevel(): number {
    return Math.round(this.userZoom * 100);
  }

  /**
   * Get the current Live2D model instance
   */
  getModel(): Live2DModel | null {
    return this.model;
  }

  /**
   * Check if model is loaded
   */
  isModelLoaded(): boolean {
    return this.model !== null;
  }

  /**
   * Destroy everything and clean up
   */
  destroy(): void {
    this.stopLipSync();

    if (this.smoothLoopId) {
      cancelAnimationFrame(this.smoothLoopId);
      this.smoothLoopId = null;
    }

    if (this.model) {
      this.model.destroy();
      this.model = null;
    }

    if (this.app) {
      this.app.destroy(false, { children: true, texture: true, baseTexture: true });
      this.app = null;
    }

    this.config = null;
    this.analyser = null;
  }
}

// Singleton instance
export const live2dService = new Live2DService();
