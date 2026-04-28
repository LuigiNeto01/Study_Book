import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsState {
  theme: 'light' | 'dark';
  defaultStyle: string;
  setTheme: (theme: 'light' | 'dark') => void;
  setDefaultStyle: (style: string) => void;
}

function applyTheme(theme: 'light' | 'dark') {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      defaultStyle: 'Direto',
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
      setDefaultStyle: (defaultStyle) => set({ defaultStyle }),
    }),
    {
      name: 'settings-storage',
      onRehydrateStorage: () => (state) => {
        if (state) applyTheme(state.theme);
      },
    }
  )
);
