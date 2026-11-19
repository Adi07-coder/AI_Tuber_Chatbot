import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { UserSettings, PersonalityTraits } from '../types';
import { checkOllamaConnection } from '../services/ollamaService';
import { VOICE_PROFILES, getVoiceProfile, type VoiceProfileId } from '../utils/voiceProfiles';
import { playVoicePreview, cancelVoicePreview } from '../services/speechService';

// ─── Types ───────────────────────────────────────────────────────────────────

type TabId = 'general' | 'appearance' | 'voice' | 'ai' | 'data';

interface SettingsPanelProps {
  settings: UserSettings;
  personality: PersonalityTraits;
  onUpdateSettings: (s: Partial<UserSettings>) => void;
  onUpdatePersonality: (p: Partial<PersonalityTraits>) => void;
  onClearChat: () => void;
  onClose: () => void;
}

type ConnectionStatus = 'idle' | 'testing' | 'connected' | 'disconnected';

// ─── Sub-components ───────────────────────────────────────────────────────────

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
        checked ? 'bg-teal-500' : 'bg-white/10'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-white/5 last:border-0">
      <div className="flex-1 min-w-0">
        <p className="text-[18px] font-semibold text-miya-text leading-snug">{label}</p>
        {description && (
          <p className="text-[14px] text-miya-muted/80 mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-xl bg-white/5 border border-white/10 p-1 gap-1">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`px-3 py-1.5 text-[15px] font-medium rounded-lg transition-all duration-200 cursor-pointer ${
            value === opt.value
              ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm'
              : 'text-miya-muted hover:text-white'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function StyledSlider({
  min,
  max,
  step,
  value,
  onChange,
  formatValue,
}: {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  formatValue?: (v: number) => string;
}) {
  return (
    <div className="flex items-center gap-3 w-full">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer bg-white/10
          [&::-webkit-slider-thumb]:appearance-none
          [&::-webkit-slider-thumb]:w-4
          [&::-webkit-slider-thumb]:h-4
          [&::-webkit-slider-thumb]:rounded-full
          [&::-webkit-slider-thumb]:bg-teal-400
          [&::-webkit-slider-thumb]:cursor-pointer
          [&::-webkit-slider-thumb]:shadow-md
          accent-teal-400"
      />
      <span className="text-[14px] text-white/90 font-mono tabular-nums w-12 text-right">
        {formatValue ? formatValue(value) : value}
      </span>
    </div>
  );
}

function SectionCard({ children, title, icon }: { children: React.ReactNode; title: string; icon: string }) {
  return (
    <div className="glass rounded-2xl border border-white/10 shadow-lg overflow-hidden mb-4">
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center gap-2.5">
        <span className="text-lg">{icon}</span>
        <span className="text-[18px] font-bold uppercase tracking-wider text-white/95">{title}</span>
      </div>
      <div className="px-4 py-1.5">{children}</div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function SettingsPanel({
  settings,
  personality,
  onUpdateSettings,
  onUpdatePersonality,
  onClearChat,
  onClose,
}: SettingsPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [micPermission, setMicPermission] = useState<'granted' | 'denied' | 'prompt' | 'unknown'>('unknown');
  const [storageInfo, setStorageInfo] = useState<string>('Calculating...');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Storage info ──────────────────────────────────────────────────────────
  useEffect(() => {
    try {
      let total = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          const val = localStorage.getItem(key) ?? '';
          total += key.length + val.length;
        }
      }
      const kb = (total * 2) / 1024;
      setStorageInfo(kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(2)} MB`);
    } catch {
      setStorageInfo('Unknown');
    }
  }, []);

  // ── Mic permission ────────────────────────────────────────────────────────
  useEffect(() => {
    navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((result) => {
      setMicPermission(result.state as typeof micPermission);
      result.onchange = () => setMicPermission(result.state as typeof micPermission);
    }).catch(() => setMicPermission('unknown'));
  }, []);

  // ── Connection test ───────────────────────────────────────────────────────
  const testConnection = useCallback(async () => {
    setConnectionStatus('testing');
    const ok = await checkOllamaConnection(settings.ollamaEndpoint);
    setConnectionStatus(ok ? 'connected' : 'disconnected');
  }, [settings.ollamaEndpoint]);

  useEffect(() => {
    testConnection();
  }, []);

  // ── Theme effect ──────────────────────────────────────────────────────────
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.add('light');
    } else {
      root.classList.remove('light');
    }
  }, [settings.theme]);

  // ── Font size effect ──────────────────────────────────────────────────────
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('font-small', 'font-medium', 'font-large');
    root.classList.add(`font-${settings.fontSize ?? 'medium'}`);
  }, [settings.fontSize]);

  // ── Reduced motion effect ─────────────────────────────────────────────────
  useEffect(() => {
    const meta = document.getElementById('reduced-motion-style') as HTMLStyleElement | null;
    if (settings.reducedMotion) {
      if (!meta) {
        const style = document.createElement('style');
        style.id = 'reduced-motion-style';
        style.textContent = '*, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }';
        document.head.appendChild(style);
      }
    } else {
      meta?.remove();
    }
  }, [settings.reducedMotion]);

  // ── Test Voice ────────────────────────────────────────────────────────────
  const testVoice = useCallback(async () => {
    if (isSpeaking) {
      cancelVoicePreview();
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    const profileId: VoiceProfileId = (settings.selectedVoiceProfile as VoiceProfileId) || 'friday';
    const profile = getVoiceProfile(profileId);

    const config = {
      selectedProfile: profileId,
      provider: settings.ttsProvider || 'auto',
      voiceMode: settings.voiceMode || 'auto',
      elevenLabsApiKey: settings.elevenLabsApiKey,
      elevenLabsVoiceId: settings.elevenLabsVoiceId || profile.onlineVoiceId,
      rate: settings.ttsRate,
      pitch: settings.ttsPitch,
      volume: settings.ttsVolume,
      recognitionLang: settings.recognitionLang,
    };

    await playVoicePreview(
      profileId,
      config,
      () => setIsSpeaking(true),
      () => setIsSpeaking(false)
    );
  }, [isSpeaking, settings]);

  // ── Export conversations ──────────────────────────────────────────────────
  const exportConversations = useCallback(() => {
    try {
      const data: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) data[key] = localStorage.getItem(key) ?? '';
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `friday-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('Export failed: ' + String(e));
    }
  }, []);

  // ── Import conversations ──────────────────────────────────────────────────
  const importConversations = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string) as Record<string, string>;
        for (const [k, v] of Object.entries(data)) {
          localStorage.setItem(k, v);
        }
        alert('Import successful! Reload the page to see changes.');
      } catch {
        alert('Invalid backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }, []);

  // ── Reset settings ────────────────────────────────────────────────────────
  const resetSettings = useCallback(() => {
    // We only reset non-sensitive keys; conversation data stays
    const keysToKeep = ['friday-conversations', 'friday-indexed-db'];
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && !keysToKeep.includes(key)) {
        if (key === 'friday-store') {
          // Reset settings in the store key but keep message portion intact
          const raw = localStorage.getItem(key);
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              if (parsed?.state?.settings) {
                delete parsed.state.settings;
                localStorage.setItem(key, JSON.stringify(parsed));
              }
            } catch { /* ignore */ }
          }
        }
      }
    }
    setShowResetConfirm(false);
    window.location.reload();
  }, []);

  // ─── Tabs config ──────────────────────────────────────────────────────────
  const tabs: { id: TabId; label: string; icon: string }[] = [
    { id: 'general', label: 'General', icon: '⚙️' },
    { id: 'appearance', label: 'Appearance', icon: '🎨' },
    { id: 'voice', label: 'Voice', icon: '🎤' },
    { id: 'ai', label: 'AI Model', icon: '🧠' },
    { id: 'data', label: 'Data', icon: '🗄️' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, x: 320 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 320 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className="absolute inset-0 z-50 glass-strong flex flex-col overflow-hidden shadow-2xl"
    >
      {/* ── Header (18px standard) ────────────────────────────────────────── */}
      <div className="px-5 py-3.5 flex items-center justify-between border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyber-500/25 to-teal-500/20 flex items-center justify-center border border-cyber-500/30">
            <span className="text-xl">⚙️</span>
          </div>
          <div>
            <h2 className="text-[20px] font-bold text-white tracking-tight leading-tight">Settings</h2>
            <p className="text-[14px] text-miya-muted/80">सेटिंग्स</p>
          </div>
        </div>
        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={onClose}
          className="w-9 h-9 rounded-xl glass glass-hover flex items-center justify-center text-miya-muted hover:text-white cursor-pointer transition-all duration-200 text-base font-bold"
        >
          ✕
        </motion.button>
      </div>

      {/* ── Body: sidebar + content ─────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar nav */}
        <nav className="w-28 flex-shrink-0 border-r border-white/5 py-3 flex flex-col gap-1.5 overflow-y-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-1 py-2 px-1.5 mx-1.5 rounded-xl text-[14px] font-medium cursor-pointer transition-all duration-200 ${
                activeTab === tab.id
                  ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30 shadow-sm'
                  : 'text-miya-muted hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="text-xl leading-none">{tab.icon}</span>
              <span className="leading-none">{tab.label}</span>
            </button>
          ))}
        </nav>

        {/* Content area */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15 }}
            >

              {/* ══════════════════════════════════════ GENERAL ══ */}
              {activeTab === 'general' && (
                <>
                  <SectionCard title="Profile" icon="👤">
                    <SettingRow label="Your Name" description="How Friday addresses you">
                      <input
                        type="text"
                        value={settings.userName}
                        onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                        placeholder="अपना नाम बताओ..."
                        className="w-36 bg-miya-surface/70 rounded-lg px-3 py-1.5 text-sm text-miya-text outline-none border border-miya-border/30 focus:border-cyber-500/50 transition-colors placeholder-miya-muted/30"
                      />
                    </SettingRow>
                    <SettingRow label="Language" description="Friday की भाषा">
                      <SegmentedControl
                        options={[
                          { label: 'हिंदी', value: 'hindi' },
                          { label: 'मराठी', value: 'marathi' },
                          { label: 'Mixed', value: 'mixed' },
                        ]}
                        value={settings.language}
                        onChange={(v) => onUpdateSettings({ language: v })}
                      />
                    </SettingRow>
                  </SectionCard>

                  <SectionCard title="Chat Behaviour" icon="💬">
                    <SettingRow label="Enter to Send" description="Press Enter to send message, Shift+Enter for new line">
                      <Toggle
                        checked={settings.enterToSend ?? true}
                        onChange={(v) => onUpdateSettings({ enterToSend: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Auto-scroll" description="Scroll to newest message automatically">
                      <Toggle
                        checked={settings.autoScroll ?? true}
                        onChange={(v) => onUpdateSettings({ autoScroll: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Show Timestamps" description="Display time on each message">
                      <Toggle
                        checked={settings.showTimestamps ?? false}
                        onChange={(v) => onUpdateSettings({ showTimestamps: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Font Size" description="Text size across the website">
                      <SegmentedControl
                        options={[
                          { label: 'S (14px)', value: 'small' },
                          { label: 'M (16px)', value: 'medium' },
                          { label: 'L (18px)', value: 'large' },
                          { label: 'XL (20px)', value: 'xlarge' },
                        ]}
                        value={settings.fontSize ?? 'medium'}
                        onChange={(v) => onUpdateSettings({ fontSize: v })}
                      />
                    </SettingRow>
                  </SectionCard>

                  <SectionCard title="Personality" icon="🎭">
                    {(
                      [
                        { key: 'cheerfulness', label: 'खुशमिज़ाज़ (Cheerfulness)' },
                        { key: 'shyness', label: 'शर्मीली (Shyness)' },
                        { key: 'playfulness', label: 'चंचल (Playfulness)' },
                        { key: 'intelligence', label: 'बुद्धिमान (Intelligence)' },
                        { key: 'caring', label: 'देखभाल (Caring)' },
                        { key: 'possessiveness', label: 'Possessive' },
                      ] as const
                    ).map(({ key, label }) => (
                      <SettingRow key={key} label={label}>
                        <div className="w-44">
                          <StyledSlider
                            min={0} max={100} step={1}
                            value={personality[key]}
                            onChange={(v) => onUpdatePersonality({ [key]: v })}
                            formatValue={(v) => `${v}%`}
                          />
                        </div>
                      </SettingRow>
                    ))}
                  </SectionCard>
                </>
              )}

              {/* ══════════════════════════════════════ APPEARANCE ══ */}
              {activeTab === 'appearance' && (
                <>
                  <SectionCard title="Theme" icon="🌗">
                    <SettingRow label="Dark / Light Theme" description="Toggle light mode (experimental)">
                      <SegmentedControl
                        options={[
                          { label: '🌙 Dark', value: 'dark' },
                          { label: '☀️ Light', value: 'light' },
                        ]}
                        value={settings.theme}
                        onChange={(v) => onUpdateSettings({ theme: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Chat Density" description="Message spacing in chat">
                      <SegmentedControl
                        options={[
                          { label: 'Compact', value: 'compact' },
                          { label: 'Normal', value: 'normal' },
                          { label: 'Cozy', value: 'comfortable' },
                        ]}
                        value={settings.chatDensity ?? 'normal'}
                        onChange={(v) => onUpdateSettings({ chatDensity: v })}
                      />
                    </SettingRow>
                  </SectionCard>

                  <SectionCard title="Avatar" icon="🌸">
                    <SettingRow label="Show Avatar" description="Display Live2D avatar">
                      <Toggle
                        checked={settings.avatarVisible ?? true}
                        onChange={(v) => onUpdateSettings({ avatarVisible: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Avatar Size" description="Scale of the avatar on screen">
                      <SegmentedControl
                        options={[
                          { label: 'S', value: 'small' },
                          { label: 'M', value: 'medium' },
                          { label: 'L', value: 'large' },
                        ]}
                        value={settings.avatarSize ?? 'medium'}
                        onChange={(v) => onUpdateSettings({ avatarSize: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Live2D Model Path" description="Path to .model3.json file">
                      <input
                        type="text"
                        value={settings.live2dModelPath}
                        onChange={(e) => onUpdateSettings({ live2dModelPath: e.target.value })}
                        className="w-44 bg-miya-surface/70 rounded-lg px-3 py-1.5 text-xs text-miya-text font-mono outline-none border border-miya-border/30 focus:border-cyber-500/50 transition-colors"
                        placeholder="/live2d/miya/miya.model3.json"
                      />
                    </SettingRow>
                  </SectionCard>

                  <SectionCard title="Effects" icon="✨">
                    <SettingRow label="Particle Background" description="Animated particles in background">
                      <Toggle
                        checked={settings.particlesEnabled ?? true}
                        onChange={(v) => onUpdateSettings({ particlesEnabled: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Reduced Motion" description="Minimize animations for accessibility">
                      <Toggle
                        checked={settings.reducedMotion ?? false}
                        onChange={(v) => onUpdateSettings({ reducedMotion: v })}
                      />
                    </SettingRow>
                  </SectionCard>
                </>
              )}

              {/* ══════════════════════════════════════ VOICE ══ */}
              {activeTab === 'voice' && (
                <>
                  {/* Preferred Voice Profile */}
                  <SectionCard title="Preferred Voice" icon="🎭">
                    <div className="py-2 space-y-2">
                      {(['friday', 'jessica', 'rachel'] as VoiceProfileId[]).map((vid) => {
                        const prof = VOICE_PROFILES[vid];
                        const isSelected = (settings.selectedVoiceProfile || 'friday') === vid;
                        return (
                          <div
                            key={vid}
                            onClick={() =>
                              onUpdateSettings({
                                selectedVoiceProfile: vid,
                                elevenLabsVoiceId: prof.onlineVoiceId,
                              })
                            }
                            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                              isSelected
                                ? 'bg-teal-500/15 border-teal-500/40 shadow-sm shadow-teal-500/10'
                                : 'bg-white/5 border-white/5 hover:border-white/15 hover:bg-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span className="text-2xl">{prof.icon}</span>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className={`text-[16px] font-bold ${isSelected ? 'text-teal-300' : 'text-white'}`}>
                                    {prof.name}
                                  </span>
                                  {vid === 'friday' && (
                                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 font-semibold uppercase">
                                      Default
                                    </span>
                                  )}
                                </div>
                                <p className="text-[13px] text-miya-muted/80 mt-0.5">{prof.tagline}</p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                const config = {
                                  selectedProfile: vid,
                                  provider: settings.ttsProvider || 'auto',
                                  voiceMode: settings.voiceMode || 'auto',
                                  elevenLabsApiKey: settings.elevenLabsApiKey,
                                  elevenLabsVoiceId: prof.onlineVoiceId,
                                  rate: settings.ttsRate,
                                  pitch: settings.ttsPitch,
                                  volume: settings.ttsVolume,
                                  recognitionLang: settings.recognitionLang,
                                };
                                await playVoicePreview(vid, config);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-teal-500/30 bg-teal-500/10 text-teal-300 hover:bg-teal-500/25 transition-all text-[13px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
                              title={`Preview ${prof.name}'s voice`}
                            >
                              <span>▶</span>
                              <span>Preview</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </SectionCard>

                  {/* Voice Mode */}
                  <SectionCard title="Voice Mode" icon="⚡">
                    <SettingRow
                      label="Voice Operation Mode"
                      description="Automatic fallback ensures speech is never interrupted"
                    >
                      <select
                        value={settings.voiceMode || 'auto'}
                        onChange={(e) =>
                          onUpdateSettings({
                            voiceMode: e.target.value as 'auto' | 'online' | 'offline',
                          })
                        }
                        className="bg-miya-surface/70 border border-miya-border/30 rounded-xl py-1.5 px-3 text-[14px] text-miya-text focus:outline-none focus:border-teal-500/50"
                      >
                        <option value="auto">⚡ Automatic (Online with Offline Fallback)</option>
                        <option value="online">🎙️ Online Only (ElevenLabs AI Voice)</option>
                        <option value="offline">🌐 Offline Only (Licensed Local Voice)</option>
                      </select>
                    </SettingRow>
                    <div className="py-2 text-[13px] text-miya-muted/70 leading-relaxed border-t border-white/5 mt-1">
                      {settings.voiceMode === 'offline' ? (
                        <span>🌐 Operating in 100% offline mode using licensed local speech models without network access.</span>
                      ) : settings.voiceMode === 'online' ? (
                        <span>🎙️ Enforcing high-fidelity ElevenLabs online AI voice generation.</span>
                      ) : (
                        <span>⚡ Smart mode: Uses official ElevenLabs online voice and seamlessly falls back to licensed offline speech if network drops or service times out.</span>
                      )}
                    </div>
                  </SectionCard>

                  {/* Speaking Controls */}
                  <SectionCard title="Speaking Controls" icon="🔊">
                    <SettingRow label="Voice Enabled" description="Friday speaks her responses aloud">
                      <Toggle
                        checked={settings.voiceEnabled}
                        onChange={(v) => onUpdateSettings({ voiceEnabled: v })}
                      />
                    </SettingRow>
                    <SettingRow label="Speaking Speed" description={`${settings.ttsRate.toFixed(1)}×`}>
                      <div className="w-44">
                        <StyledSlider
                          min={0.5} max={2.0} step={0.1}
                          value={settings.ttsRate}
                          onChange={(v) => onUpdateSettings({ ttsRate: v })}
                          formatValue={(v) => `${v.toFixed(1)}×`}
                        />
                      </div>
                    </SettingRow>
                    <SettingRow label="Volume" description={`${Math.round(settings.ttsVolume * 100)}%`}>
                      <div className="w-44">
                        <StyledSlider
                          min={0} max={1} step={0.05}
                          value={settings.ttsVolume}
                          onChange={(v) => onUpdateSettings({ ttsVolume: v })}
                          formatValue={(v) => `${Math.round(v * 100)}%`}
                        />
                      </div>
                    </SettingRow>

                    {/* Test voice button */}
                    <div className="py-3 flex items-center justify-between border-t border-white/5 mt-2">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={testVoice}
                          disabled={isSpeaking}
                          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[14px] font-medium border transition-all cursor-pointer ${
                            isSpeaking
                              ? 'border-teal-500/40 bg-teal-500/10 text-teal-300/60'
                              : 'border-teal-500/40 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20'
                          }`}
                        >
                          {isSpeaking ? (
                            <>
                              <span className="inline-block w-2.5 h-2.5 rounded-full bg-teal-400 animate-pulse" />
                              Speaking...
                            </>
                          ) : (
                            <>🔊 Test Selected Voice</>
                          )}
                        </button>
                        <span className="text-[13px] text-miya-muted/60 italic">
                          "{getVoiceProfile((settings.selectedVoiceProfile as VoiceProfileId) || 'friday').sampleText.slice(0, 32)}..."
                        </span>
                      </div>
                    </div>
                  </SectionCard>

                  {/* Microphone & Recognition */}
                  <SectionCard title="Microphone & Language" icon="🎙️">
                    <SettingRow label="Recognition Language" description="Preferred language for speech-to-text">
                      <select
                        value={settings.recognitionLang}
                        onChange={(e) => onUpdateSettings({ recognitionLang: e.target.value })}
                        className="bg-miya-surface/70 border border-miya-border/30 rounded-xl py-1.5 px-3 text-[14px] text-miya-text focus:outline-none focus:border-teal-500/50"
                      >
                        <option value="hi-IN">हिंदी (Hindi - India)</option>
                        <option value="mr-IN">मराठी (Marathi - India)</option>
                        <option value="en-IN">English India (en-IN)</option>
                        <option value="en-US">English US (en-US)</option>
                      </select>
                    </SettingRow>
                    <SettingRow label="Mic Permission" description="Current browser microphone access status">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                        micPermission === 'granted'
                          ? 'bg-green-500/15 text-green-300 border-green-500/30'
                          : micPermission === 'denied'
                          ? 'bg-red-500/15 text-red-300 border-red-500/30'
                          : 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          micPermission === 'granted' ? 'bg-green-400' : micPermission === 'denied' ? 'bg-red-400' : 'bg-yellow-400'
                        }`} />
                        {micPermission === 'granted' ? 'Allowed' : micPermission === 'denied' ? 'Blocked' : 'Not set'}
                      </span>
                    </SettingRow>
                  </SectionCard>

                  {/* Status & Availability Overview */}
                  <SectionCard title="Voice Status" icon="📡">
                    <div className="py-2 space-y-2 text-[14px]">
                      <div className="flex justify-between items-center py-1.5 border-b border-white/5">
                        <span className="text-miya-muted/80">Active Voice Profile:</span>
                        <span className="font-semibold text-white flex items-center gap-1.5">
                          <span>{getVoiceProfile((settings.selectedVoiceProfile as VoiceProfileId) || 'friday').icon}</span>
                          <span>{getVoiceProfile((settings.selectedVoiceProfile as VoiceProfileId) || 'friday').name}</span>
                        </span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-white/5">
                        <span className="text-miya-muted/80">Online Availability:</span>
                        <span className="flex items-center gap-1.5 text-emerald-300 font-medium">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          <span>ElevenLabs ({getVoiceProfile((settings.selectedVoiceProfile as VoiceProfileId) || 'friday').name})</span>
                        </span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-white/5">
                        <span className="text-miya-muted/80">Offline Alternative:</span>
                        <span className="flex items-center gap-1.5 text-cyan-300 font-medium">
                          <span className="w-2 h-2 rounded-full bg-cyan-400" />
                          <span>{getVoiceProfile((settings.selectedVoiceProfile as VoiceProfileId) || 'friday').offlineConfig.description}</span>
                        </span>
                      </div>
                      <div className="flex justify-between items-center py-1.5">
                        <span className="text-miya-muted/80">Active Engine:</span>
                        <span className="text-white/90 font-medium capitalize">
                          {settings.voiceMode === 'offline' ? 'Offline Speech Engine' : 'Automatic Online Engine'}
                        </span>
                      </div>
                    </div>
                  </SectionCard>
                </>
              )}

              {/* ══════════════════════════════════════ AI MODEL ══ */}
              {activeTab === 'ai' && (
                <>
                  <SectionCard title="LM Studio / Ollama" icon="🧠">
                    {/* Quick presets */}
                    <div className="flex gap-2 py-3 border-b border-miya-border/20">
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ ollamaEndpoint: 'http://127.0.0.1:1234', modelName: 'qwen2.5-coder-7b-instruct' });
                          setTimeout(testConnection, 100);
                        }}
                        className="flex-1 py-2 px-3 text-xs font-medium rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 transition-all cursor-pointer text-center"
                      >
                        ⚡ LM Studio (Qwen 2.5)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ ollamaEndpoint: 'http://localhost:11434', modelName: 'llama3:8b' });
                          setTimeout(testConnection, 100);
                        }}
                        className="flex-1 py-2 px-3 text-xs font-medium rounded-xl border border-miya-border/40 bg-miya-surface/60 text-miya-muted hover:text-white hover:bg-miya-surface transition-all cursor-pointer text-center"
                      >
                        🦙 Ollama (Llama 3)
                      </button>
                    </div>

                    <SettingRow label="AI Service Address" description="Local LM Studio or Ollama connection address">
                      <input
                        type="text"
                        value={settings.ollamaEndpoint}
                        onChange={(e) => onUpdateSettings({ ollamaEndpoint: e.target.value })}
                        placeholder="http://127.0.0.1:1234"
                        className="w-48 bg-miya-surface/70 rounded-lg px-3 py-1.5 text-xs text-miya-text font-mono outline-none border border-miya-border/30 focus:border-cyber-500/50 transition-colors"
                      />
                    </SettingRow>
                    <SettingRow label="Model Identifier" description="Name of the active local intelligence model">
                      <input
                        type="text"
                        value={settings.modelName}
                        onChange={(e) => onUpdateSettings({ modelName: e.target.value })}
                        placeholder="qwen2.5-coder-7b-instruct"
                        className="w-48 bg-miya-surface/70 rounded-lg px-3 py-1.5 text-xs text-miya-text font-mono outline-none border border-miya-border/30 focus:border-cyber-500/50 transition-colors"
                      />
                    </SettingRow>

                    {/* Connection status */}
                    <div className="flex items-center gap-3 py-3 border-b border-miya-border/20">
                      <div className="relative flex-shrink-0">
                        <div className={`w-2.5 h-2.5 rounded-full ${
                          connectionStatus === 'connected' ? 'bg-green-400' :
                          connectionStatus === 'disconnected' ? 'bg-red-400' :
                          connectionStatus === 'testing' ? 'bg-yellow-400 animate-pulse' :
                          'bg-miya-muted/40'
                        }`} />
                        {connectionStatus === 'connected' && (
                          <div className="absolute inset-0 rounded-full bg-green-400 animate-ping opacity-40" />
                        )}
                      </div>
                      <span className={`text-sm flex-1 font-medium ${
                        connectionStatus === 'connected' ? 'text-green-300' :
                        connectionStatus === 'disconnected' ? 'text-red-300' :
                        connectionStatus === 'testing' ? 'text-yellow-300' :
                        'text-miya-muted'
                      }`}>
                        {connectionStatus === 'connected' ? 'Connected & Ready' :
                         connectionStatus === 'disconnected' ? 'Disconnected' :
                         connectionStatus === 'testing' ? 'Testing...' : 'Unknown'}
                      </span>
                      <button
                        type="button"
                        onClick={testConnection}
                        disabled={connectionStatus === 'testing'}
                        className="text-xs text-cyber-400 hover:text-cyber-300 cursor-pointer font-semibold transition-colors px-3 py-1.5 rounded-lg hover:bg-cyber-500/10 disabled:opacity-50"
                      >
                        {connectionStatus === 'testing' ? 'Testing…' : 'Test'}
                      </button>
                    </div>

                    {/* Backend URL & Relative Model Path info */}
                    <div className="py-2.5 text-xs text-miya-muted/60 space-y-1.5 border-t border-miya-border/10 mt-1">
                      <div>
                        Bridge server:{' '}
                        <code className="bg-miya-surface/60 px-1.5 py-0.5 rounded text-cyber-300/80">http://localhost:3001</code>
                      </div>
                      <div>
                        Model file location:{' '}
                        <code className="bg-miya-surface/60 px-1.5 py-0.5 rounded text-teal-300/80">C:\Users\Aditya\Downloads\NLP\llm model (..\..\llm model)</code>
                      </div>
                    </div>
                  </SectionCard>

                  <SectionCard title="Conversation Tuning" icon="🎛️">
                    <SettingRow label="Creativity Level" description="Higher values make responses more conversational and varied">
                      <div className="w-44">
                        <StyledSlider
                          min={0.1} max={2.0} step={0.05}
                          value={settings.temperature ?? 0.8}
                          onChange={(v) => onUpdateSettings({ temperature: v })}
                          formatValue={(v) => v.toFixed(2)}
                        />
                      </div>
                    </SettingRow>
                    <SettingRow label="Response Length" description="Maximum tokens/words Friday generates per turn">
                      <div className="w-44">
                        <StyledSlider
                          min={256} max={4096} step={64}
                          value={settings.maxTokens ?? 1024}
                          onChange={(v) => onUpdateSettings({ maxTokens: v })}
                          formatValue={(v) => `${v}`}
                        />
                      </div>
                    </SettingRow>
                  </SectionCard>
                </>
              )}

              {/* ══════════════════════════════════════ DATA ══ */}
              {activeTab === 'data' && (
                <>
                  <SectionCard title="Storage" icon="💾">
                    <SettingRow label="Local Storage Used" description="Estimated size of all app data">
                      <span className="text-sm font-mono text-cyber-300 bg-cyber-500/10 border border-cyber-500/20 px-3 py-1 rounded-lg">
                        {storageInfo}
                      </span>
                    </SettingRow>
                    <div className="py-3 border-b border-miya-border/20">
                      <p className="text-xs text-miya-muted/70 leading-relaxed">
                        🔒 All data is stored <strong className="text-miya-text/80">locally on your device</strong>. Nothing is sent to any server except your AI model endpoint and ElevenLabs (if enabled).
                      </p>
                    </div>
                  </SectionCard>

                  <SectionCard title="Backup & Restore" icon="📦">
                    <div className="flex gap-3 py-3 border-b border-miya-border/20">
                      <button
                        type="button"
                        onClick={exportConversations}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border border-cyber-500/30 bg-cyber-500/10 text-cyber-300 hover:bg-cyber-500/20 transition-all cursor-pointer"
                      >
                        📤 Export Backup
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border border-miya-border/40 bg-miya-surface/60 text-miya-muted hover:text-white hover:bg-miya-surface transition-all cursor-pointer"
                      >
                        📥 Import Backup
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json"
                        onChange={importConversations}
                        className="hidden"
                      />
                    </div>
                  </SectionCard>

                  <SectionCard title="Danger Zone" icon="⚠️">
                    {/* Clear conversations */}
                    <div className="py-3 border-b border-miya-border/20">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-miya-text">Clear All Conversations</p>
                          <p className="text-xs text-miya-muted/70 mt-0.5">Permanently delete all chat history</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowClearConfirm(true)}
                          className="flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-all cursor-pointer"
                        >
                          🗑️ Clear
                        </button>
                      </div>
                      <AnimatePresence>
                        {showClearConfirm && (
                          <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30"
                          >
                            <p className="text-xs text-red-200 mb-3">सारी चैट डिलीट हो जाएगी। पक्का? This cannot be undone.</p>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => { onClearChat(); setShowClearConfirm(false); }}
                                className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-red-500/30 text-red-200 hover:bg-red-500/50 cursor-pointer transition-all"
                              >
                                Yes, Delete All
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowClearConfirm(false)}
                                className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-miya-surface/60 text-miya-muted hover:text-white cursor-pointer transition-all"
                              >
                                Cancel
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Reset settings */}
                    <div className="py-3">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-miya-text">Reset App Settings</p>
                          <p className="text-xs text-miya-muted/70 mt-0.5">Restore defaults — will not delete conversations</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowResetConfirm(true)}
                          className="flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium border border-orange-500/30 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 transition-all cursor-pointer"
                        >
                          🔄 Reset
                        </button>
                      </div>
                      <AnimatePresence>
                        {showResetConfirm && (
                          <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            className="mt-3 p-3 rounded-xl bg-orange-500/10 border border-orange-500/30"
                          >
                            <p className="text-xs text-orange-200 mb-3">Settings will be reset to defaults. App will reload. Conversations are safe.</p>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={resetSettings}
                                className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-orange-500/30 text-orange-200 hover:bg-orange-500/50 cursor-pointer transition-all"
                              >
                                Yes, Reset
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowResetConfirm(false)}
                                className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-miya-surface/60 text-miya-muted hover:text-white cursor-pointer transition-all"
                              >
                                Cancel
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </SectionCard>

                  {/* Local-first notice */}
                  <div className="mt-2 flex items-start gap-2 p-3 rounded-xl bg-miya-surface/40 border border-miya-border/20">
                    <span className="text-base flex-shrink-0">🛡️</span>
                    <p className="text-xs text-miya-muted/80 leading-relaxed">
                      <strong className="text-miya-text/80">Local-first:</strong> Friday stores everything on your device. No accounts, no cloud sync, no telemetry.
                    </p>
                  </div>
                </>
              )}

            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
