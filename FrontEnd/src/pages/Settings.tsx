import { useSettingsStore } from '@/stores/useSettingsStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { User, Palette, MessageSquare, LogOut } from 'lucide-react';

const STYLES = ['Direto', 'Didático', 'Técnico', 'Resumido', 'Detalhado', 'Casual'];

function Section({ icon: Icon, title, children }: {
  icon: React.ElementType; title: string; children: React.ReactNode;
}) {
  return (
    <div className="glass rounded-2xl p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl"
          style={{ background: 'rgba(124,58,237,0.2)' }}>
          <Icon size={18} style={{ color: 'var(--primary-light)' }} />
        </div>
        <h2 className="font-display text-base font-semibold text-white">{title}</h2>
      </div>
      {children}
    </div>
  );
}

export default function Settings() {
  const { theme, setTheme, defaultStyle, setDefaultStyle } = useSettingsStore();
  const { user, logout } = useAuthStore();

  return (
    <div className="h-full overflow-y-auto p-6" style={{ color: 'var(--text-primary)' }}>
      <div className="mx-auto max-w-2xl space-y-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Configurações</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>Gerencie sua conta e preferências.</p>
        </div>

        {/* Account */}
        <Section icon={User} title="Conta">
          <div className="flex items-center gap-4">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl text-xl font-bold font-display text-white"
              style={{ background: 'var(--gradient)' }}
            >
              {user?.name?.split(' ').map((n) => n[0]).slice(0,2).join('') ?? 'U'}
            </div>
            <div>
              <p className="font-semibold text-white">{user?.name ?? '—'}</p>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{user?.email ?? '—'}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all hover:bg-red-500/10"
            style={{ background: 'var(--bg-high)', color: '#f43f5e' }}
          >
            <LogOut size={15} /> Sair da conta
          </button>
        </Section>

        {/* Appearance */}
        <Section icon={Palette} title="Aparência">
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Tema</label>
            <div className="flex gap-3">
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  className="flex-1 rounded-xl py-2.5 text-sm font-medium font-display transition-all"
                  style={{
                    background: theme === t ? 'var(--gradient)' : 'var(--bg-high)',
                    color: theme === t ? '#fff' : 'var(--text-muted)',
                    boxShadow: theme === t ? '0 0 16px rgba(124,58,237,0.3)' : 'none',
                  }}
                >
                  {t === 'light' ? '☀️ Claro' : '🌙 Escuro'}
                </button>
              ))}
            </div>
          </div>
        </Section>

        {/* Chat Preferences */}
        <Section icon={MessageSquare} title="Preferências de Chat">
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
              Estilo de Resposta Padrão
            </label>
            <div className="flex flex-wrap gap-2">
              {STYLES.map((s) => (
                <button
                  key={s}
                  onClick={() => setDefaultStyle(s)}
                  className="rounded-full px-4 py-1.5 text-xs font-medium transition-all"
                  style={{
                    background: defaultStyle === s ? 'var(--gradient)' : 'var(--bg-high)',
                    color: defaultStyle === s ? '#fff' : 'var(--text-muted)',
                    border: defaultStyle === s ? 'none' : '1px solid var(--glass-border)',
                    boxShadow: defaultStyle === s ? '0 0 12px rgba(124,58,237,0.25)' : 'none',
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
