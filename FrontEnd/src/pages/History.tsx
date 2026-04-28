import { useChatStore } from '@/stores/useChatStore';
import { conversationService } from '@/services/conversationService';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Trash2, Edit2, Clock } from 'lucide-react';
import { useState, useCallback, useEffect } from 'react';
import toast from 'react-hot-toast';

const COLORS = ['#7c3aed','#06b6d4','#f59e0b','#10b981','#f43f5e','#8b5cf6'];

export default function History() {
  const { sessions, removeSession, renameSession, setCurrentSessionId, setSessions } = useChatStore();
  const navigate = useNavigate();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');

  const loadConversations = useCallback(async () => {
    try {
      const list = await conversationService.list();
      const mapped = list.map((c) => ({
        id: String(c.id),
        title: c.title,
        lastUpdated: c.updated_at,
        messages: [],
        responseStyle: c.response_style,
      }));
      setSessions(mapped);
    } catch { /* ignore */ }
  }, [setSessions]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  const open = (id: string) => { setCurrentSessionId(id); navigate('/chat'); };

  const startEdit = (id: string, title: string) => { setEditingId(id); setEditVal(title); };

  const saveEdit = async (id: string) => {
    if (!editVal.trim()) { setEditingId(null); return; }
    renameSession(id, editVal.trim());
    setEditingId(null);
    try {
      if (!id.startsWith('tmp-')) {
        await conversationService.update(Number(id), { title: editVal.trim() });
      }
      toast.success('Conversa renomeada.');
    } catch { toast.error('Não foi possível renomear.'); }
  };

  const handleDelete = async (id: string) => {
    try {
      if (!id.startsWith('tmp-')) await conversationService.delete(Number(id));
      removeSession(id);
      toast.success('Conversa excluída.');
    } catch { toast.error('Não foi possível excluir.'); }
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6" style={{ color: 'var(--text-primary)' }}>
      <div>
        <h1 className="font-display text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Histórico de Conversas</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
          Acesse e gerencie suas conversas anteriores.
        </p>
      </div>

      {sessions.length === 0 ? (
        <div className="glass flex flex-col items-center justify-center gap-4 rounded-2xl p-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: 'var(--bg-high)' }}>
            <Clock size={24} style={{ color: 'var(--text-subtle)' }} />
          </div>
          <div>
            <p className="font-display font-semibold" style={{ color: 'var(--text-primary)' }}>Nenhum histórico ainda</p>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              Suas conversas aparecem aqui após o primeiro chat.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          {sessions.map((s, i) => {
            const color = COLORS[i % COLORS.length];
            return (
              <div key={s.id}
                className="glass flex items-center gap-4 rounded-2xl px-5 py-4 transition-all hover:bg-white/5 cursor-pointer"
                onClick={() => editingId !== s.id && open(s.id)}>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold font-display text-white"
                  style={{ backgroundColor: color }}>
                  {s.title[0]}
                </div>

                <div className="flex-1 min-w-0">
                  {editingId === s.id ? (
                    <input autoFocus value={editVal}
                      onChange={(e) => setEditVal(e.target.value)}
                      onBlur={() => saveEdit(s.id)}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(s.id); if (e.key === 'Escape') setEditingId(null); }}
                      onClick={(e) => e.stopPropagation()}
                      className="input-ghost w-full rounded-lg px-3 py-1.5 text-sm" />
                  ) : (
                    <>
                      <p className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>{s.title}</p>
                      <div className="flex gap-3 mt-0.5">
                        <span className="text-xs" style={{ color: 'var(--text-subtle)' }}>
                          {s.messages.length} msg{s.messages.length !== 1 ? 's' : ''}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--text-subtle)' }}>
                          {format(new Date(s.lastUpdated), "dd 'de' MMM 'às' HH:mm", { locale: ptBR })}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => startEdit(s.id, s.title)}
                    className="rounded-lg p-2 transition-all hover:bg-white/5"
                    title="Renomear" style={{ color: 'var(--text-muted)' }}>
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => handleDelete(s.id)}
                    className="rounded-lg p-2 transition-all hover:bg-red-500/10"
                    title="Excluir" style={{ color: '#f43f5e' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
