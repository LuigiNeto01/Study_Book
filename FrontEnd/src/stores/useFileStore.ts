import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface FileItem {
  id: string;      // string in UI = backend numeric id as string
  name: string;
  type: string;
  size: number;
  uploadDate: string;
  status: 'pending' | 'processing' | 'ready' | 'failed' | 'error';
}

interface FileState {
  files: FileItem[];
  selectedFiles: string[];   // array of string IDs
  setFiles: (files: FileItem[]) => void;
  addFile: (file: FileItem) => void;
  updateFile: (id: string, patch: Partial<FileItem>) => void;
  removeFile: (id: string) => void;
  toggleSelection: (id: string) => void;
  clearSelection: () => void;
}

export const useFileStore = create<FileState>()(
  persist(
    (set) => ({
      files: [],
      selectedFiles: [],
      setFiles: (files) => set({ files }),
      addFile: (file) => set((state) => ({ files: [file, ...state.files] })),
      updateFile: (id, patch) =>
        set((state) => ({
          files: state.files.map((f) => (f.id === id ? { ...f, ...patch } : f)),
        })),
      removeFile: (id) =>
        set((state) => ({
          files: state.files.filter((f) => f.id !== id),
          selectedFiles: state.selectedFiles.filter((fid) => fid !== id),
        })),
      toggleSelection: (id) =>
        set((state) => ({
          selectedFiles: state.selectedFiles.includes(id)
            ? state.selectedFiles.filter((fid) => fid !== id)
            : [...state.selectedFiles, id],
        })),
      clearSelection: () => set({ selectedFiles: [] }),
    }),
    { name: 'file-storage' }
  )
);
