import { api } from './api';

// ─── Shapes ────────────────────────────────────────────────────────────────

export interface BackendFile {
  id: number;
  user_id: number;
  original_name: string;
  mime_type: string;
  extension: string;
  size_bytes: number;
  storage_path: string;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  error_message: string | null;
  created_at: string;
}

// ─── Calls ─────────────────────────────────────────────────────────────────

export const fileService = {
  list: async (): Promise<BackendFile[]> => {
    const { data } = await api.get<BackendFile[]>('/files');
    return data;
  },

  upload: async (file: File, onProgress?: (pct: number) => void): Promise<BackendFile> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post<BackendFile>('/files/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    });
    return data;
  },

  delete: async (fileId: number): Promise<void> => {
    await api.delete(`/files/${fileId}`);
  },
};
