import { Link, useLocation } from 'react-router-dom';
import { MessageSquare, FolderOpen, History, Settings } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { cn } from '@/utils/cn';

const nav = [
  { href: '/chat',     Icon: MessageSquare, label: 'Chat' },
  { href: '/files',    Icon: FolderOpen,    label: 'Arquivos' },
  { href: '/history',  Icon: History,       label: 'Histórico' },
  { href: '/settings', Icon: Settings,      label: 'Config' },
];

export default function Sidebar() {
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const initials = user?.name?.split(' ').map((n) => n[0]).slice(0, 2).join('') ?? 'U';

  return (
    <aside
      className="flex h-full w-16 flex-col items-center gap-2 py-5"
      style={{ backgroundColor: 'var(--bg-low)', borderRight: '1px solid var(--glass-border)' }}
    >
      {/* Logo */}
      <div
        className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold font-display text-white shrink-0"
        style={{ background: 'var(--gradient)', boxShadow: '0 0 16px rgba(124,58,237,0.4)' }}
      >
        SB
      </div>

      {/* Nav Icons */}
      <nav className="flex flex-1 flex-col items-center gap-1">
        {nav.map(({ href, Icon, label }) => {
          const active = location.pathname.startsWith(href);
          return (
            <Link
              key={href}
              to={href}
              title={label}
              className={cn(
                'relative flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200',
                active ? 'sidebar-pill-active text-white' : 'text-textMuted hover:bg-white/5 hover:text-white'
              )}
              style={active ? { color: '#fff' } : { color: 'var(--text-muted)' }}
            >
              <Icon size={20} />
            </Link>
          );
        })}
      </nav>

      {/* User Avatar / Logout */}
      <button
        onClick={logout}
        title="Sair"
        className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold font-display text-white transition-all hover:opacity-80"
        style={{ background: 'var(--gradient)' }}
      >
        {initials}
      </button>
    </aside>
  );
}
