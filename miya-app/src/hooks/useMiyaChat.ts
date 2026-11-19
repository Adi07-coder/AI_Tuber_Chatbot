import { useState, useCallback, useRef } from 'react';
import type { ChatMessage } from '../types';
import { useMiyaStore } from '../store/useMiyaStore';
import { useConversationStore } from '../store/conversationStore';
import { sendMessageToOllama } from '../services/ollamaService';
import { detectEmotion, detectJealousy, detectSmartReaction } from '../utils/emotionDetector';
import { saveMessage, generateTitle, updateConversation } from '../db/chatDB';

export function useMiyaChat() {
  const {
    messages, addMessage, setTyping, isTyping,
    currentMood, setMood,
    relationship, updateAffection, updateTrust,
    personality,
    memories, addMemory,
    settings,
  } = useMiyaStore();

  const [currentAction, setCurrentAction] = useState<string | null>('idle');
  const abortControllerRef = useRef<AbortController | null>(null);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setTyping(false);
    setCurrentAction('idle');
  }, [setTyping]);

  const triggerAvatarAction = useCallback((act: string) => {
    setCurrentAction(act);
    setTimeout(() => {
      setCurrentAction('idle');
    }, 4000);
  }, []);

  const sendMessage = useCallback(
    async (text: string, onStream?: (chunk: string) => void, inputType: 'text' | 'voice' = 'text') => {
      if (isTyping || !text.trim()) return;

      // Ensure active conversation exists
      let convId = useConversationStore.getState().activeConversationId;
      const conversations = useConversationStore.getState().conversations;
      const currentConv = conversations.find(c => c.id === convId);

      if (!convId || !currentConv) {
        convId = await useConversationStore.getState().createNewConversation();
      }

      // If conversation is brand new or untitled, auto-generate title from first message
      if (messages.length === 0 || currentConv?.title === 'New Conversation') {
        const title = generateTitle(text);
        await updateConversation(convId, { title });
        useConversationStore.getState().updateTitle(convId, title);
      }

      // Add user message
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: `user-${now}`,
        conversationId: convId,
        role: 'user',
        content: text,
        timestamp: now,
        status: 'done',
        inputType,
      };

      // Persist to IndexedDB immediately
      await saveMessage({
        id: userMsg.id,
        conversationId: convId,
        role: 'user',
        content: text,
        createdAt: now,
        timestamp: now,
        status: 'done',
        inputType,
      });

      addMessage(userMsg);

      // ── Smart Contextual Reaction & Emotion Detection ─────────────
      const jealousyResult = detectJealousy(text);

      if (jealousyResult.isJealous) {
        // Snap to pouty immediately
        setMood('ruthi');
        setCurrentAction('empathy');
        updateAffection(-2 * jealousyResult.intensity);
        updateTrust(-1 * jealousyResult.intensity);
      } else {
        const reaction = detectSmartReaction(text);
        if (reaction.confidence > 0.4) {
          setMood(reaction.mood);
          setCurrentAction(reaction.action);
        } else {
          const { mood: detectedMood, confidence } = detectEmotion(text);
          if (confidence > 0.35) {
            setMood(detectedMood);
          }
        }

        // Increase affection for positive interaction
        updateAffection(0.5);
        updateTrust(0.3);
      }

      // Try to extract memories from user message (avoiding duplicates)
      extractMemories(text, memories, addMemory);

      // Get AI response — set thinking state while processing
      setTyping(true);
      setCurrentAction('thinking');

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const allMessages = [...messages, userMsg];
        const response = await sendMessageToOllama(
          allMessages,
          currentMood,
          personality,
          relationship,
          settings.userName,
          settings.language,
          memories,
          settings.ollamaEndpoint,
          settings.modelName,
          onStream,
          {
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            signal: controller.signal,
          }
        );

        const replyNow = Date.now();

        // Interpret response to update facial expression during speaking
        const responseReaction = detectSmartReaction(response);
        if (responseReaction.confidence > 0.5) {
          setMood(responseReaction.mood);
          setCurrentAction(responseReaction.action);
        } else {
          // Context-aware speaking posture: never inappropriately smile during sad topics
          if (currentMood === 'chintit' || currentMood === 'ruthi') {
            setCurrentAction('empathy');
          } else if (currentMood === 'utsahit') {
            setCurrentAction('laugh');
          } else if (currentMood === 'sharmili') {
            setCurrentAction('shy');
          } else {
            setCurrentAction('smile');
          }
        }

        const assistantMsg: ChatMessage = {
          id: `friday-${replyNow}`,
          conversationId: convId,
          role: 'assistant',
          content: response,
          timestamp: replyNow,
          mood: currentMood,
          status: 'done',
          inputType: 'text',
        };

        // Persist assistant message to IndexedDB
        await saveMessage({
          id: assistantMsg.id,
          conversationId: convId,
          role: 'assistant',
          content: response,
          createdAt: replyNow,
          timestamp: replyNow,
          status: 'done',
          inputType: 'text',
          mood: currentMood,
        });

        addMessage(assistantMsg);

        // Refresh conversation list to update preview and timestamp
        useConversationStore.getState().loadConversations();
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          console.log('[useMiyaChat] Message generation stopped by user');
        } else {
          console.error('[useMiyaChat] Error receiving response:', err);
        }
        setCurrentAction('idle');
      } finally {
        abortControllerRef.current = null;
        setTyping(false);
      }
    },
    [
      messages, addMessage, setTyping, isTyping,
      currentMood, setMood, relationship, updateAffection, updateTrust,
      personality, memories, addMemory, settings,
    ]
  );

  return {
    sendMessage,
    stopGeneration,
    isTyping,
    messages,
    currentMood,
    currentAction,
    triggerAvatarAction,
  };
}

function extractMemories(
  text: string,
  existingMemories: Array<{ content: string }>,
  addMemory: (m: { id: string; type: 'fact' | 'preference' | 'event'; content: string; timestamp: number; importance: number }) => void
) {
  const isDuplicate = (keyword: string) => {
    const kw = keyword.toLowerCase().trim();
    return existingMemories.some(m => m.content.toLowerCase().includes(kw));
  };

  // Name detection
  const nameMatch = text.match(/(?:मेरा नाम|my name is|i'm|i am|मैं )\s*(.{2,20}?)(?:\s|$|\.)/i);
  if (nameMatch && !isDuplicate(nameMatch[1])) {
    addMemory({
      id: `mem-${Date.now()}-name`,
      type: 'fact',
      content: `User's name might be: ${nameMatch[1].trim()}`,
      timestamp: Date.now(),
      importance: 9,
    });
  }

  // Like/dislike detection
  const likeMatch = text.match(/(?:मुझे|i like|i love|favourite|favorite|पसंद)\s+(.{2,30}?)(?:\s|$|\.)/i);
  if (likeMatch && !isDuplicate(likeMatch[1])) {
    addMemory({
      id: `mem-${Date.now()}-like`,
      type: 'preference',
      content: `User likes: ${likeMatch[1].trim()}`,
      timestamp: Date.now(),
      importance: 7,
    });
  }

  // Sad/problem detection
  const lower = text.toLowerCase();
  if (lower.match(/(?:problem|issue|sad|दुखी|परेशान|tension|stressed)/) && !isDuplicate('stressed/sad')) {
    addMemory({
      id: `mem-${Date.now()}-emotion`,
      type: 'event',
      content: `User seemed stressed/sad at this time`,
      timestamp: Date.now(),
      importance: 6,
    });
  }
}

export { useMiyaChat as useFridayChat };
