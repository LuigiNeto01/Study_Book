import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Message {
  id: string;          // backend numeric id as string, or temp id
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  contextFiles?: string[];  // file IDs used as context for this message
}

export interface ChatSession {
  id: string;          // backend numeric id as string
  title: string;
  lastUpdated: string;
  messages: Message[];
  responseStyle?: string;
}

interface ChatState {
  sessions: ChatSession[];
  currentSessionId: string | null;
  isLoading: boolean;
  setSessions: (sessions: ChatSession[]) => void;
  setCurrentSessionId: (id: string | null) => void;
  addMessage: (sessionId: string, message: Message) => void;
  setMessages: (sessionId: string, messages: Message[]) => void;
  addSession: (session: ChatSession) => void;
  updateSession: (id: string, patch: Partial<ChatSession>) => void;
  removeSession: (id: string) => void;
  renameSession: (id: string, newTitle: string) => void;
  setIsLoading: (loading: boolean) => void;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      sessions: [],
      currentSessionId: null,
      isLoading: false,

      setSessions: (sessions) => set({ sessions }),

      setCurrentSessionId: (id) => set({ currentSessionId: id }),

      addMessage: (sessionId, message) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId
              ? { ...s, messages: [...s.messages, message], lastUpdated: new Date().toISOString() }
              : s
          ),
        })),

      setMessages: (sessionId, messages) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId ? { ...s, messages } : s
          ),
        })),

      addSession: (session) =>
        set((state) => ({
          sessions: [session, ...state.sessions],
          currentSessionId: session.id,
        })),

      updateSession: (id, patch) =>
        set((state) => ({
          sessions: state.sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        })),

      removeSession: (id) =>
        set((state) => ({
          sessions: state.sessions.filter((s) => s.id !== id),
          currentSessionId: state.currentSessionId === id ? null : state.currentSessionId,
        })),

      renameSession: (id, newTitle) =>
        set((state) => ({
          sessions: state.sessions.map((s) => (s.id === id ? { ...s, title: newTitle } : s)),
        })),

      setIsLoading: (loading) => set({ isLoading: loading }),
    }),
    { name: 'chat-storage' }
  )
);
