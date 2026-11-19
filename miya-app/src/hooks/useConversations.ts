import { useEffect, useMemo, useCallback } from 'react';
import { useConversationStore } from '../store/conversationStore';
import { useMiyaStore } from '../store/useMiyaStore';
import type { Conversation, ConversationGroup, ChatMessage } from '../types';
import {
  getConversationMessages,
  exportAllData,
  importData,
  type ExportData,
} from '../db/chatDB';

function isSameDay(d1: Date, d2: Date) {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

export function groupConversations(conversations: Conversation[]): ConversationGroup[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const groups: Record<string, Conversation[]> = {
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    'Previous 30 Days': [],
    'Older Conversations': [],
  };

  for (const conv of conversations) {
    const date = new Date(conv.lastMessageAt || conv.createdAt);

    if (isSameDay(date, today)) {
      groups.Today.push(conv);
    } else if (isSameDay(date, yesterday)) {
      groups.Yesterday.push(conv);
    } else if (date >= sevenDaysAgo) {
      groups['Previous 7 Days'].push(conv);
    } else if (date >= thirtyDaysAgo) {
      groups['Previous 30 Days'].push(conv);
    } else {
      groups['Older Conversations'].push(conv);
    }
  }

  const result: ConversationGroup[] = [];
  const order = ['Today', 'Yesterday', 'Previous 7 Days', 'Previous 30 Days', 'Older Conversations'];

  for (const label of order) {
    if (groups[label].length > 0) {
      result.push({
        label,
        items: groups[label],
      });
    }
  }

  return result;
}

export function formatConversationTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (isSameDay(date, today)) {
    return timeStr;
  } else if (isSameDay(date, yesterday)) {
    return `Yesterday, ${timeStr}`;
  } else {
    return `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${timeStr}`;
  }
}

export function useConversations() {
  const {
    conversations,
    activeConversationId,
    searchQuery,
    isLoading,
    loadConversations,
    createNewConversation,
    switchConversation,
    updateTitle,
    deleteConversation,
    clearAll,
    setSearchQuery,
  } = useConversationStore();

  // Load conversations on mount
  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Sync messages into useMiyaStore whenever activeConversationId changes
  useEffect(() => {
    if (!activeConversationId) {
      useMiyaStore.setState({ messages: [] });
      return;
    }

    let isMounted = true;
    getConversationMessages(activeConversationId)
      .then((records) => {
        if (!isMounted) return;
        const mapped: ChatMessage[] = records.map((r) => ({
          id: r.id,
          conversationId: r.conversationId,
          role: r.role,
          content: r.content,
          timestamp: r.timestamp || r.createdAt,
          mood: r.mood as any,
          emotion: r.emotion,
          status: r.status,
          inputType: r.inputType,
        }));
        useMiyaStore.setState({ messages: mapped });
      })
      .catch((err) => {
        console.error('[useConversations] Failed to load messages for conversation:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [activeConversationId]);

  const groupedConversations = useMemo(
    () => groupConversations(conversations),
    [conversations]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const exportJSON = useCallback(async () => {
    const data = await exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `friday-conversations-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const importJSON = useCallback(
    async (file: File): Promise<{ success: boolean; count: number; error?: string }> => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as ExportData;
        if (!data.conversations || !Array.isArray(data.conversations)) {
          return { success: false, count: 0, error: 'Invalid format: conversations array missing' };
        }
        await importData(data);
        await loadConversations();
        return { success: true, count: data.conversations.length };
      } catch (err: any) {
        return { success: false, count: 0, error: err?.message || 'Failed to parse JSON file' };
      }
    },
    [loadConversations]
  );

  return {
    conversations,
    groupedConversations,
    activeConversationId,
    activeConversation,
    searchQuery,
    isLoading,
    createNewConversation,
    switchConversation,
    updateTitle,
    deleteConversation,
    clearAll,
    setSearchQuery,
    exportJSON,
    importJSON,
  };
}
