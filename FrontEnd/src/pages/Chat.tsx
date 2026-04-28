import { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useChatStore, Message } from '@/stores/useChatStore';
import { useFileStore } from '@/stores/useFileStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { chatService, ResponseStyle } from '@/services/conversationService';
import { conversationService as cs } from '@/services/conversationService';
import { Send, Paperclip, Settings2, X, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import toast from 'react-hot-toast';

const STYLES: { label: string; value: ResponseStyle }[] = [
  { label: 'Direto',     value: 'direto'     },
  { label: 'Didático',   value: 'didatico'   },
  { label: 'Técnico',    value: 'tecnico'    },
  { label: 'Resumido',   value: 'resumido'   },
  { label: 'Detalhado',  value: 'detalhado'  },
  { label: 'Casual',     value: 'casual'     },
];

const SESSION_COLORS = ['#7c3aed', '#06b6d4', '#f59e0b', '#10b981', '#f43f5e'];

export default function Chat() {
  const [input, setInput] = useState('');
  const [style, setStyle] = useState<ResponseStyle>('direto');
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const {
    sessions, currentSessionId, addSession, addMessage,
    setCurrentSessionId, isLoading, setIsLoading,
    setSessions, updateSession, removeSession,
  } = useChatStore();
  const { files, selectedFiles, toggleSelection } = useFileStore();
  const { defaultStyle } = useSettingsStore();

  useEffect(() => {
    setStyle((defaultStyle?.toLowerCase() as ResponseStyle) ?? 'direto');
  }, [defaultStyle]);

  // Load conversations from backend on mount — preserves locally loaded messages
  const loadConversations = useCallback(async () => {
    try {
      const list = await cs.list();
      const currentSessions = useChatStore.getState().sessions;
      const mapped = list.map((c) => {
        // Keep messages already loaded locally so they don't disappear
        const existing = currentSessions.find((s) => s.id === String(c.id));
        return {
          id: String(c.id),
          title: c.title,
          lastUpdated: c.updated_at,
          messages: existing?.messages ?? [],
          responseStyle: c.response_style,
        };
      });
      setSessions(mapped);
    } catch { /* network offline or 401 */ }
  }, [setSessions]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  const currentSession = sessions.find((s) => s.id === currentSessionId);
  const messages = currentSession?.messages ?? [];
  const selectedFilesData = files.filter((f) => selectedFiles.includes(f.id));

  // Load messages when switching sessions
  useEffect(() => {
    if (!currentSessionId) return;
    const session = sessions.find((s) => s.id === currentSessionId);
    if (session && session.messages.length > 0) return; // already loaded
    cs.get(Number(currentSessionId)).then((conv) => {
      if (!conv.messages) return;
      const msgs: Message[] = conv.messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          id: String(m.id),
          role: m.role as 'user' | 'assistant',
          content: m.content,
          timestamp: m.created_at,
        }));
      useChatStore.getState().setMessages(currentSessionId, msgs);
    }).catch(() => {});
  }, [currentSessionId]); // eslint-disable-line

  useEffect(() => {
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
  }, [messages, isLoading]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userContent = input.trim();
    setInput('');
    if (textareaRef.current) { textareaRef.current.style.height = 'auto'; }

    // Optimistic user message
    const tempId = `tmp-${Date.now()}`;
    const userMsg: Message = {
      id: tempId,
      role: 'user',
      content: userContent,
      timestamp: new Date().toISOString(),
      contextFiles: [...selectedFiles],
    };

    let sid = currentSessionId;
    if (!sid) {
      // Temp session for optimistic UI
      const tempSid = `tmp-${Date.now()}`;
      addSession({
        id: tempSid,
        title: userContent.slice(0, 50),
        lastUpdated: new Date().toISOString(),
        messages: [],
      });
      sid = tempSid;
    }
    addMessage(sid, userMsg);
    setIsLoading(true);

    try {
      const res = await chatService.send({
        conversation_id: sid.startsWith('tmp-') ? null : Number(sid),
        message: userContent,
        file_ids: selectedFiles.map(Number).filter(Boolean),
        response_style: style,
      });

      const realSid = String(res.conversation_id);

      // If this was a new conversation, replace temp session with real one
      if (sid.startsWith('tmp-')) {
        const state = useChatStore.getState();
        const session = state.sessions.find((s) => s.id === sid);
        if (session) {
          state.removeSession(sid);
          addSession({
            id: realSid,
            title: session.title,
            lastUpdated: new Date().toISOString(),
            messages: [
              { ...userMsg, id: String(res.user_message.id) },
            ],
            responseStyle: style,
          });
        }
        sid = realSid;
      } else {
        // Update user message with real ID
        updateSession(sid, { lastUpdated: new Date().toISOString() });
      }

      const aiMsg: Message = {
        id: String(res.assistant_message.id),
        role: 'assistant',
        content: res.assistant_message.content,
        timestamp: res.assistant_message.created_at,
      };
      addMessage(sid, aiMsg);
      const finalSid = sid;
      // Update session title from backend (in case it was auto-generated)
      // without wiping messages — just refresh metadata
      cs.list().then((list) => {
        const found = list.find((c) => String(c.id) === finalSid);
        if (found) {
          useChatStore.getState().updateSession(finalSid, { title: found.title });
        }
      }).catch(() => {});
    } catch (err: any) {
      toast.error(err.message ?? 'Erro ao enviar mensagem.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      if (!id.startsWith('tmp-')) await cs.delete(Number(id));
      removeSession(id);
      toast.success('Conversa excluída.');
    } catch { toast.error('Não foi possível excluir.'); }
  };

  const handleNewChat = () => {
    setCurrentSessionId(null);
  };

  return (
    <div className="flex h-full min-h-0" style={{ backgroundColor: 'var(--bg)' }}>

      {/* ── Recent Chats Panel ───────────────────────────── */}
      <aside
        className="hidden md:flex w-64 flex-col shrink-0 py-4 px-3 gap-3"
        style={{ backgroundColor: 'var(--bg-low)', borderRight: '1px solid var(--glass-border)' }}
      >
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-subtle)' }}>
            Chats Recentes
          </p>
          <div className="flex gap-1">
            <button onClick={loadConversations} title="Atualizar"
              className="rounded-lg p-1.5 transition-all hover:bg-white/5" style={{ color: 'var(--text-muted)' }}>
              <RefreshCw size={13} />
            </button>
            <button onClick={handleNewChat} title="Novo chat"
              className="rounded-lg p-1.5 transition-all hover:bg-white/5" style={{ color: 'var(--text-muted)' }}>
              <Plus size={13} />
            </button>
          </div>
        </div>

        {sessions.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center px-2">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: 'var(--bg-high)' }}>
              <ChevronRight size={18} style={{ color: 'var(--text-subtle)' }} />
            </div>
            <p className="text-xs" style={{ color: 'var(--text-subtle)' }}>Nenhuma conversa ainda</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1 overflow-y-auto flex-1">
            {sessions.map((s, i) => {
              const active = s.id === currentSessionId;
              const color = SESSION_COLORS[i % SESSION_COLORS.length];
              return (
                <button
                  key={s.id}
                  onClick={() => setCurrentSessionId(s.id)}
                  className="group flex items-start gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition-all relative"
                  style={{ backgroundColor: active ? 'var(--bg-high)' : 'transparent' }}
                >
                  <div className="mt-0.5 h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-white text-xs font-bold font-display"
                    style={{ backgroundColor: color }}>
                    {s.title[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>{s.title}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-subtle)' }}>
                      {format(new Date(s.lastUpdated), "dd MMM", { locale: ptBR })}
                    </p>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDeleteSession(s.id); }}
                    className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 rounded p-1 transition-all hover:bg-red-500/10"
                    style={{ color: '#f43f5e' }} title="Excluir">
                    <X size={11} />
                  </button>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* ── Chat Window ────────────────────────────────── */}
      <div className="flex flex-1 flex-col overflow-hidden">

        {/* Messages */}
        <div className="glow-container flex-1 overflow-y-auto overflow-x-hidden px-6 py-6 min-h-0">
          <div className="glow-violet" style={{ top: '-100px', right: '-150px', opacity: 0.5 }} />
          <div className="glow-cyan"   style={{ bottom: '-100px', left: '-150px', opacity: 0.4 }} />

          {messages.length === 0 ? (
            <div className="relative z-10 flex h-full min-h-[60vh] flex-col items-center justify-center text-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold font-display text-white"
                style={{ background: 'var(--gradient)', boxShadow: '0 0 32px rgba(124,58,237,0.4)' }}>
                SB
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>Como posso ajudar?</h2>
                <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                  Selecione arquivos de contexto e comece a conversar com sua IA.
                </p>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-col gap-5 w-full pb-4">
              {messages.map((msg) => (
                <div key={msg.id}
                  className={`flex w-full ${msg.role === 'user' ? 'justify-end pl-12 sm:pl-24' : 'justify-start pr-12 sm:pr-24'}`}>
                  <div className={`max-w-[65%] px-5 py-4 ${
                    msg.role === 'user' ? 'msg-user msg-enter-right' : 'msg-ai msg-enter-left'
                  }`}>
                    {msg.role === 'user' && msg.contextFiles && msg.contextFiles.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1">
                        {msg.contextFiles.map((fid) => {
                          const f = files.find((x) => x.id === fid);
                          return f ? (
                            <span key={fid} className="text-xs px-2 py-0.5 rounded-full"
                              style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}>
                              📄 {f.name}
                            </span>
                          ) : null;
                        })}
                      </div>
                    )}
                    <div className="prose text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    </div>
                    <p className="mt-2 text-xs opacity-50"
                      style={{ textAlign: msg.role === 'user' ? 'right' : 'left' }}>
                      {format(new Date(msg.timestamp), 'HH:mm')}
                    </p>
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start pr-24">
                  <div className="msg-ai msg-enter-left px-5 py-4 flex items-center gap-2">
                    <div className="typing-dot" />
                    <div className="typing-dot" />
                    <div className="typing-dot" />
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="shrink-0 px-6 pb-5 pt-3"
          style={{ borderTop: '1px solid var(--glass-border)', backgroundColor: 'var(--bg)' }}>
          <div className="mx-auto space-y-2">
            {/* File chips + style selector */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex flex-wrap gap-1.5">
                {selectedFilesData.map((f) => (
                  <span key={f.id} className="chip">
                    📄 {f.name}
                    <button onClick={() => toggleSelection(f.id)} className="ml-1 opacity-60 hover:opacity-100"><X size={10} /></button>
                  </span>
                ))}
                {files.length > 0 && selectedFiles.length === 0 && (
                  <span className="text-xs" style={{ color: 'var(--text-subtle)' }}>Selecione arquivos como contexto</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Settings2 size={13} style={{ color: 'var(--text-subtle)' }} />
                <select value={style} onChange={(e) => setStyle(e.target.value as ResponseStyle)}
                  className="text-xs font-medium focus:outline-none cursor-pointer rounded-lg px-2 py-1"
                  style={{ background: 'var(--bg-high)', color: 'var(--text-muted)', border: '1px solid var(--glass-border)' }}>
                  {STYLES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            </div>

            {/* Input bar */}
            <div className="glass flex items-end gap-3 rounded-2xl px-4 py-3"
              style={{ boxShadow: '0 8px 32px rgba(0,0,0,0.3)' }}>
              <button className="mb-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} title="Anexar arquivo">
                <Paperclip size={18} />
              </button>
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder="Pergunte algo sobre seus documentos..."
                rows={1}
                className="flex-1 resize-none bg-transparent text-sm focus:outline-none"
                style={{ color: 'var(--text-primary)', maxHeight: '160px', overflowY: 'auto', lineHeight: '1.5' }}
                onInput={(e) => {
                  const t = e.currentTarget;
                  t.style.height = 'auto';
                  t.style.height = Math.min(t.scrollHeight, 160) + 'px';
                }}
              />
              <button onClick={handleSend} disabled={!input.trim() || isLoading}
                className="btn-gradient mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                title="Enviar">
                <Send size={15} />
              </button>
            </div>
            <p className="text-center text-xs" style={{ color: 'var(--text-subtle)' }}>
              Enter para enviar · Shift+Enter para nova linha
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
