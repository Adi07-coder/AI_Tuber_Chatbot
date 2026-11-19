import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Conversation } from '../types';
import {
  getConversations,
  createConversation,
  updateConversation,
  deleteConversation as deleteConversationDB,
  clearAllConversations,
  searchConversations,
} from '../db/chatDB';

interface ConversationState {
  conversations: Conversation[];
  activeConversationId: string | null;
  searchQuery: string;
  isLoading: boolean;

  // Actions
  loadConversations: () => Promise<void>;
  createNewConversation: (title?: string) => Promise<string>;
  switchConversation: (id: string) => void;
  updateTitle: (id: string, title: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
  setSearchQuery: (query: string) => void;
}

export const useConversationStore = create<ConversationState>()(
  persist(
    (set, get) => ({
      conversations: [],
      activeConversationId: null,
      searchQuery: '',
      isLoading: false,

      loadConversations: async () => {
        set({ isLoading: true });
        try {
          const { searchQuery } = get();
          const list = searchQuery
            ? await searchConversations(searchQuery)
            : await getConversations();

          set({ conversations: list });

          // If no active conversation, or active conversation not in list, pick latest or create one
          const currentActive = get().activeConversationId;
          if (!currentActive && list.length > 0) {
            set({ activeConversationId: list[0].id });
          } else if (currentActive && !list.some((c) => c.id === currentActive)) {
            if (list.length > 0) {
              set({ activeConversationId: list[0].id });
            } else {
              set({ activeConversationId: null });
            }
          }
        } catch (err) {
          console.error('[ConversationStore] Failed to load conversations:', err);
        } finally {
          set({ isLoading: false });
        }
      },

      createNewConversation: async (title = 'New Conversation') => {
        const id = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        try {
          const newConv = await createConversation(id, title);
          set((state) => ({
            conversations: [newConv, ...state.conversations],
            activeConversationId: id,
          }));
          return id;
        } catch (err) {
          console.error('[ConversationStore] Failed to create conversation:', err);
          return id;
        }
      },

      switchConversation: (id: string) => {
        set({ activeConversationId: id });
      },

      updateTitle: async (id: string, title: string) => {
        try {
          await updateConversation(id, { title });
          set((state) => ({
            conversations: state.conversations.map((c) =>
              c.id === id ? { ...c, title, updatedAt: Date.now() } : c
            ),
          }));
        } catch (err) {
          console.error('[ConversationStore] Failed to update title:', err);
        }
      },

      deleteConversation: async (id: string) => {
        try {
          await deleteConversationDB(id);
          const remaining = get().conversations.filter((c) => c.id !== id);
          const nextActive =
            get().activeConversationId === id
              ? remaining.length > 0
                ? remaining[0].id
                : null
              : get().activeConversationId;

          set({
            conversations: remaining,
            activeConversationId: nextActive,
          });
        } catch (err) {
          console.error('[ConversationStore] Failed to delete conversation:', err);
        }
      },

      clearAll: async () => {
        try {
          await clearAllConversations();
          set({
            conversations: [],
            activeConversationId: null,
          });
        } catch (err) {
          console.error('[ConversationStore] Failed to clear conversations:', err);
        }
      },

      setSearchQuery: (query: string) => {
        set({ searchQuery: query });
        get().loadConversations();
      },
    }),
    {
      name: 'friday-active-conversation',
      partialize: (state) => ({
        activeConversationId: state.activeConversationId,
      }),
    }
  )
);
