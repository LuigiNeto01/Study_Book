import { api } from './api';

// ─── Shapes ────────────────────────────────────────────────────────────────

export type ResponseStyle =
  | 'direto' | 'didatico' | 'tecnico' | 'resumido' | 'detalhado' | 'casual';

export interface BackendMessage {
  id: number;
  conversation_id: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

export interface BackendConversation {
  id: number;
  user_id: number;
  title: string;
  response_style: ResponseStyle;
  summary: string | null;
  created_at: string;
  updated_at: string;
  messages?: BackendMessage[];
}

// ─── Calls ─────────────────────────────────────────────────────────────────

export const conversationService = {
  list: async (): Promise<BackendConversation[]> => {
    const { data } = await api.get<BackendConversation[]>('/conversations');
    return data;
  },

  create: async (title?: string, response_style?: ResponseStyle): Promise<BackendConversation> => {
    const { data } = await api.post<BackendConversation>('/conversations', { title, response_style });
    return data;
  },

  get: async (id: number): Promise<BackendConversation> => {
    const { data } = await api.get<BackendConversation>(`/conversations/${id}`);
    return data;
  },

  update: async (id: number, payload: { title?: string; response_style?: ResponseStyle }): Promise<BackendConversation> => {
    const { data } = await api.patch<BackendConversation>(`/conversations/${id}`, payload);
    return data;
  },

  delete: async (id: number): Promise<void> => {
    await api.delete(`/conversations/${id}`);
  },
};

// ─── Chat ──────────────────────────────────────────────────────────────────

export interface SendMessagePayload {
  conversation_id?: number | null;
  message: string;
  file_ids?: number[];
  response_style?: ResponseStyle | null;
}

export interface SendMessageResponse {
  conversation_id: number;
  user_message: BackendMessage;
  assistant_message: BackendMessage;
  used_chunk_ids: number[];
  summary_updated: boolean;
}

export const chatService = {
  send: async (payload: SendMessagePayload): Promise<SendMessageResponse> => {
    const { data } = await api.post<SendMessageResponse>('/chat/message', payload);
    return data;
  },
};
