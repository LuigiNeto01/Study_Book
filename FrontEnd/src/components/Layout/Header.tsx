import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { Moon, Sun } from 'lucide-react';
import { useEffect } from 'react';

export default function Header() {
  const { user } = useAuthStore();
  const { theme, setTheme } = useSettingsStore();

  useEffect(() => {
    document.documentElement.className = theme;
  }, [theme]);

  const initials = user?.name?.split(' ').map((n) => n[0]).slice(0, 2).join('') ?? 'U';

  return (
    <header
      className="flex h-14 shrink-0 items-center justify-end gap-3 px-5"
      style={{ borderBottom: '1px solid var(--glass-border)', backgroundColor: 'var(--bg)' }}
    >
      {/* AI Ready status */}
      <div className="flex items-center gap-2 rounded-full px-3 py-1"
        style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)' }}>
        <span className="pulse-dot" />
        <span className="text-xs font-medium" style={{ color: '#22c55e' }}>AI Ready</span>
      </div>

      {/* Theme toggle */}
      <button
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        className="flex h-8 w-8 items-center justify-center rounded-lg transition-all hover:bg-white/5"
        style={{ color: 'var(--text-muted)' }}
        title="Alternar tema"
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>

      {/* User info */}
      <div className="flex items-center gap-2.5">
        <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
          {user?.name ?? 'Usuário'}
        </span>
        <div
          className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold font-display text-white"
          style={{ background: 'var(--gradient)' }}
        >
          {initials}
        </div>
      </div>
    </header>
  );
}
