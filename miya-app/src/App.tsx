import { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMiyaStore } from './store/useMiyaStore';
import { useMiyaChat } from './hooks/useMiyaChat';
import { useVoiceConversation } from './hooks/useVoiceConversation';
import { useConversations } from './hooks/useConversations';
import AppLayout from './components/layout/AppLayout';
import ChatSidebar from './components/sidebar/ChatSidebar';
import ChatInterface from './components/ChatInterface';
import Live2DCanvas from './components/Live2DCanvas';
import VoiceControls from './components/VoiceControls';
import VoiceSelector from './components/VoiceSelector';
import SubtitleOverlay from './components/SubtitleOverlay';
import RelationshipPanel from './components/RelationshipPanel';
import SettingsPanel from './components/SettingsPanel';
import ParticleBackground from './components/ParticleBackground';
import { getRelationshipTier } from './utils/emotionDetector';
import { MOOD_CONFIGS } from './utils/moodConfig';
import { getVoiceProfile, type VoiceProfileId } from './utils/voiceProfiles';

function App() {
  const {
    currentMood,
    relationship, memories,
    personality, setPersonality,
    settings, updateSettings,
    isTyping,
    messages,
  } = useMiyaStore();

  const {
    groupedConversations,
    activeConversationId,
    activeConversation,
    searchQuery,
    createNewConversation,
    switchConversation,
    updateTitle,
    deleteConversation,
    clearAll,
    setSearchQuery,
    exportJSON,
    importJSON,
  } = useConversations();

  const {
    sendMessage,
    stopGeneration,
    currentAction,
    triggerAvatarAction,
  } = useMiyaChat();

  const [streamingText, setStreamingText] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [subtitleText, setSubtitleText] = useState('');
  const [subtitleSpeaker, setSubtitleSpeaker] = useState<'user' | 'friday' | null>(null);
  const [showSubtitle, setShowSubtitle] = useState(false);
  const lastResponseRef = useRef('');

  // ── Sync global typography (font size) and theme immediately to document root ──
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('font-small', 'font-medium', 'font-large', 'font-xlarge');
    const size = settings.fontSize || 'medium';
    root.classList.add(`font-${size}`);

    if (settings.theme === 'light') {
      root.classList.add('light');
    } else {
      root.classList.remove('light');
    }
  }, [settings.fontSize, settings.theme]);

  /**
   * Core message handler used by BOTH typed chat and voice conversation.
   */
  const handleSendMessage = useCallback(
    async (text: string, inputType: 'text' | 'voice' = 'text'): Promise<string> => {
      setStreamingText('');
      lastResponseRef.current = '';

      await sendMessage(text, (chunk) => {
        setStreamingText(chunk);
        lastResponseRef.current = chunk;
      }, inputType);

      setStreamingText('');

      // Show user subtitle for voice input
      if (inputType === 'voice') {
        setSubtitleText(text);
        setSubtitleSpeaker('user');
        setShowSubtitle(true);
      }

      return lastResponseRef.current;
    },
    [sendMessage]
  );

  // TTS config (defaults to 'auto' for smart online/offline fallback with profile support)
  const ttsConfig = useMemo(() => {
    const profile = getVoiceProfile(settings.selectedVoiceProfile || 'friday');
    return {
      selectedProfile: settings.selectedVoiceProfile || 'friday',
      provider: settings.ttsProvider || 'auto',
      voiceMode: settings.voiceMode || 'auto',
      elevenLabsApiKey: settings.elevenLabsApiKey || 'sk_566222fca404ef9fec606ea7c952bb0875d38e81cb8e80c0',
      elevenLabsVoiceId: settings.elevenLabsVoiceId || profile.onlineVoiceId,
      rate: settings.ttsRate,
      pitch: settings.ttsPitch,
      volume: settings.ttsVolume,
      recognitionLang: settings.language === 'hindi' ? 'hi-IN' : settings.language === 'marathi' ? 'mr-IN' : 'hi-IN',
    };
  }, [
    settings.selectedVoiceProfile,
    settings.ttsProvider,
    settings.voiceMode,
    settings.elevenLabsApiKey,
    settings.elevenLabsVoiceId,
    settings.ttsRate,
    settings.ttsPitch,
    settings.ttsVolume,
    settings.language,
  ]);

  const handleSelectVoiceProfile = useCallback(
    (id: VoiceProfileId) => {
      const profile = getVoiceProfile(id);
      updateSettings({
        selectedVoiceProfile: id,
        elevenLabsVoiceId: profile.onlineVoiceId,
      });
    },
    [updateSettings]
  );

  // ── Voice conversation state machine with automatic online/offline switching
  const {
    isConversationActive,
    conversationState,
    isSpeaking,
    isListening,
    interimTranscript,
    isSTTSupported,
    isTTSSupported,
    voiceNotification,
    error: voiceError,
    startConversation,
    stopConversation,
    cancelSpeech,
    speak,
  } = useVoiceConversation({
    ttsConfig,
    lang: settings.language === 'hindi' ? 'hi-IN' : settings.language === 'marathi' ? 'mr-IN' : 'hi-IN',
    isMuted,
    silenceDebounceMs: 1000,
    onUserMessage: async (text) => {
      const response = await handleSendMessage(text, 'voice');
      if (response) {
        setSubtitleText(response);
        setSubtitleSpeaker('friday');
        setShowSubtitle(true);
        setTimeout(() => setShowSubtitle(false), 10000);
      }
      return response;
    },
  });

  // ── Typed chat message handler ───────────────────────────────────────────
  const handleTypedSendMessage = useCallback(
    async (text: string) => {
      const response = await handleSendMessage(text, 'text');
      if (!isConversationActive && !isMuted && response && settings.voiceEnabled) {
        setSubtitleText(response);
        setSubtitleSpeaker('friday');
        setShowSubtitle(true);
        await speak(response);
        setTimeout(() => setShowSubtitle(false), 3000);
      }
    },
    [handleSendMessage, isConversationActive, isMuted, speak, settings.voiceEnabled]
  );

  // ── Microphone toggle ────────────────────────────────────────────────────
  const handleToggleListen = useCallback(() => {
    if (isConversationActive) {
      stopConversation();
    } else {
      startConversation();
    }
  }, [isConversationActive, startConversation, stopConversation]);

  const handleToggleMute = useCallback(() => {
    if (!isMuted) {
      cancelSpeech();
    }
    setIsMuted((prev) => !prev);
  }, [isMuted, cancelSpeech]);

  const moodConfig = MOOD_CONFIGS[currentMood];
  const tierInfo = getRelationshipTier(relationship.affection);

  // ── 1. LEFT SIDEBAR (Navigation & History) ────────────────────────────────
  const sidebarContent = (
    <ChatSidebar
      groups={groupedConversations}
      activeId={activeConversationId}
      searchQuery={searchQuery}
      onSelectConversation={switchConversation}
      onNewConversation={() => createNewConversation()}
      onRenameConversation={updateTitle}
      onDeleteConversation={deleteConversation}
      onSearchChange={setSearchQuery}
      onOpenSettings={() => setShowSettings(true)}
      onOpenRelationship={() => setShowProfile(true)}
      onExportJSON={exportJSON}
      onImportJSON={importJSON}
    />
  );

  // ── 2. CENTRE AVATAR (Permanently Centred Anime Character) ───────────────
  const avatarContent = (
    <div className="h-full w-full relative overflow-hidden bg-black flex items-center justify-center">
      {/* Subtle ambient lighting behind character */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
        <div
          className="w-[480px] h-[480px] rounded-full transition-all duration-1000 opacity-60"
          style={{
            background: `radial-gradient(circle, ${moodConfig.color}15 0%, transparent 70%)`,
            filter: 'blur(70px)',
          }}
        />
      </div>

      {/* Top Status & Relationship Badge (Floating Overlay, Balanced 18px system) */}
      <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
        <div className="glass rounded-xl px-3.5 py-1.5 flex items-center gap-2 shadow-md border border-white/10 bg-black/50 backdrop-blur-md">
          <div className="relative flex items-center justify-center w-2 h-2">
            <div className="absolute w-2 h-2 rounded-full bg-teal-400" />
            <div className="absolute w-2 h-2 rounded-full bg-teal-400 animate-ping opacity-60" />
          </div>
          <span className="text-[16px] font-semibold bg-gradient-to-r from-cyber-300 to-teal-400 bg-clip-text text-transparent">
            Friday AI
          </span>
          <span className="text-[14px] text-miya-muted/70">•</span>
          <span className="text-[14px] font-medium" style={{ color: tierInfo.color }}>
            {tierInfo.label}
          </span>
        </div>
      </div>

      {/* Live2D Avatar - Absolute 100% full viewport for maximum model visibility */}
      <div className="absolute inset-0 z-10 w-full h-full overflow-hidden">
        <Live2DCanvas
          mood={currentMood}
          isTyping={isTyping}
          isSpeaking={isSpeaking}
          action={currentAction || undefined}
          onActionTriggered={triggerAvatarAction}
          avatarSize={settings.avatarSize || 'medium'}
          avatarVisible={settings.avatarVisible !== false}
        />
      </div>

      {/* Voice Controls floating at bottom */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
        <VoiceControls
          isListening={isListening}
          isSpeaking={isSpeaking}
          isMuted={isMuted}
          isSTTSupported={isSTTSupported}
          isTTSSupported={isTTSSupported}
          interimTranscript={interimTranscript}
          isConversationActive={isConversationActive}
          conversationState={conversationState}
          voiceError={voiceError}
          onToggleListen={handleToggleListen}
          onToggleMute={handleToggleMute}
          onOpenVoiceSettings={() => setShowSettings(true)}
          speakerName={getVoiceProfile(settings.selectedVoiceProfile || 'friday').name}
        />
      </div>
    </div>
  );

  // ── 3. RIGHT CHAT INTERFACE (Complete Conversation System) ───────────────
  const chatContent = (
    <div className="h-full flex flex-col relative overflow-hidden bg-black/95">
      {/* Top Header of Chat Panel (dynamic typography standard) */}
      <div className="px-3.5 py-2.5 border-b border-white/5 flex items-center justify-between bg-black/60 backdrop-blur-md shrink-0">
        <div className="min-w-0">
          <h1 className="text-app-lg font-bold text-white truncate leading-tight">
            {activeConversation?.title || 'Conversation'}
          </h1>
          <div className="flex items-center gap-1.5 text-app-sm text-miya-muted/80 mt-0.5">
            <span>{messages.length} messages</span>
            <span>•</span>
            <span className="capitalize">{moodConfig.label}</span>
          </div>
        </div>

        {/* Real-time Voice Mode Indicator */}
        <div className="flex items-center gap-1.5">
          {isConversationActive && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-500/15 border border-teal-500/30 text-app-xs text-teal-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
              <span>Voice</span>
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Message History & Fixed Composer */}
      <div className="flex-1 overflow-hidden min-h-0">
        <ChatInterface
          messages={messages}
          isTyping={isTyping}
          streamingText={streamingText}
          onSendMessage={handleTypedSendMessage}
          onStopGeneration={stopGeneration}
          isListening={isListening}
          onToggleVoice={handleToggleListen}
          isVoiceActive={isConversationActive}
          enterToSend={settings.enterToSend !== false}
          autoScroll={settings.autoScroll !== false}
          showTimestamps={settings.showTimestamps ?? false}
          chatDensity={settings.chatDensity || 'normal'}
        />
      </div>
    </div>
  );

  return (
    <div className="h-full w-full flex flex-col relative overflow-hidden bg-miya-bg select-none">
      {/* Background ambient particles */}
      {settings.particlesEnabled !== false && <ParticleBackground />}

      {/* ── 3-Column Responsive Dashboard Layout ──────────────────────── */}
      {/* [LEFT: Navigation ~19%] [CENTRE: Avatar ~41%] [RIGHT: Chat ~40%] */}
      <AppLayout
        sidebar={sidebarContent}
        avatar={avatarContent}
        chat={chatContent}
        topBarCenter={
          <VoiceSelector
            selectedProfile={settings.selectedVoiceProfile || 'friday'}
            onSelectProfile={handleSelectVoiceProfile}
            config={ttsConfig}
            onOpenSettings={() => setShowSettings(true)}
          />
        }
      />

      {/* Gentle Floating Notification Toast (Voice fallback/recovery) */}
      <AnimatePresence>
        {voiceNotification && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 glass-strong rounded-xl px-4 py-2 border border-teal-500/40 shadow-xl flex items-center gap-2.5 text-[16px] text-white"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-teal-400 animate-pulse" />
            <span className="font-medium">{voiceNotification}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtitle Overlay for Spoken Audio */}
      <SubtitleOverlay
        text={subtitleText}
        speaker={subtitleSpeaker}
        visible={showSubtitle}
        autoHideMs={6000}
      />

      {/* Relationship & Memory Overlay Panel */}
      <AnimatePresence>
        {showProfile && (
          <RelationshipPanel
            relationship={relationship}
            memories={memories}
            onClose={() => setShowProfile(false)}
          />
        )}
      </AnimatePresence>

      {/* Complete Categorized Settings Overlay Panel */}
      <AnimatePresence>
        {showSettings && (
          <SettingsPanel
            settings={settings}
            personality={personality}
            onUpdateSettings={updateSettings}
            onUpdatePersonality={setPersonality}
            onClearChat={clearAll}
            onClose={() => setShowSettings(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
