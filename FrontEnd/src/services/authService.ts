import { api } from './api';

// ─── Shapes ────────────────────────────────────────────────────────────────

export interface BackendUser {
  id: number;
  name: string;
  email: string;
  created_at: string;
}

export interface AuthResponse {
  user: BackendUser;
  token: {
    access_token: string;
    token_type: string;
    expires_in: number;
  };
}

// ─── Calls ─────────────────────────────────────────────────────────────────

export const authService = {
  register: async (name: string, email: string, password: string): Promise<AuthResponse> => {
    const { data } = await api.post<AuthResponse>('/auth/register', { name, email, password });
    return data;
  },

  login: async (email: string, password: string): Promise<AuthResponse> => {
    const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
    return data;
  },

  me: async (): Promise<BackendUser> => {
    const { data } = await api.get<BackendUser>('/auth/me');
    return data;
  },
};
