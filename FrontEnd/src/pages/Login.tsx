import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/useAuthStore';
import { authService } from '@/services/authService';
import { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

const loginSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
});
type LoginValues = z.infer<typeof loginSchema>;

export default function Login() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const [showPass, setShowPass] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginValues) => {
    setServerError(null);
    try {
      const res = await authService.login(data.email, data.password);
      login(
        { id: res.user.id, name: res.user.name, email: res.user.email },
        res.token.access_token
      );
      toast.success(`Bem-vindo, ${res.user.name}!`);
      navigate('/chat');
    } catch (err: any) {
      setServerError(err.message ?? 'Credenciais inválidas.');
    }
  };

  return (
    <div
      className="dot-grid relative flex min-h-screen items-center justify-center px-4 overflow-hidden"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      <div className="glow-violet" style={{ top: '-60px', left: '20%' }} />
      <div className="glow-cyan"   style={{ bottom: '-40px', right: '15%' }} />

      <div className="glass relative z-10 w-full max-w-md rounded-2xl p-10 shadow-2xl"
        style={{ boxShadow: '0 32px 64px rgba(0,0,0,0.5)' }}>
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl font-display text-lg font-bold text-white"
            style={{ background: 'var(--gradient)' }}>
            SB
          </div>
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Study Book AI</h1>
            <p style={{ color: 'var(--text-muted)' }} className="mt-1 text-sm">Your AI-powered study companion</p>
          </div>
        </div>

        {serverError && (
          <div className="mb-4 rounded-xl px-4 py-3 text-sm"
            style={{ background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.3)', color: '#f43f5e' }}>
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium tracking-widest uppercase" style={{ color: 'var(--text-muted)' }}>E-mail</label>
            <input type="email" placeholder="you@example.com"
              className={`input-ghost w-full rounded-xl px-4 py-3 text-sm ${errors.email ? 'error-field' : ''}`}
              {...register('email')} />
            {errors.email && <p className="text-xs text-red-400">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium tracking-widest uppercase" style={{ color: 'var(--text-muted)' }}>Senha</label>
              <Link to="#" className="text-xs" style={{ color: 'var(--text-muted)' }}>Esqueceu a senha?</Link>
            </div>
            <div className="relative">
              <input type={showPass ? 'text' : 'password'} placeholder="••••••••"
                className={`input-ghost w-full rounded-xl px-4 py-3 pr-11 text-sm ${errors.password ? 'error-field' : ''}`}
                {...register('password')} />
              <button type="button" onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }}>
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-red-400">{errors.password.message}</p>}
          </div>

          <button type="submit" disabled={isSubmitting}
            className="btn-gradient w-full rounded-full py-3 text-sm font-semibold tracking-wide flex items-center justify-center gap-2">
            {isSubmitting && <Loader2 size={16} className="animate-spin" />}
            {isSubmitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1" style={{ background: 'var(--glass-border)' }} />
          <span className="text-xs" style={{ color: 'var(--text-subtle)' }}>ou continue com</span>
          <div className="h-px flex-1" style={{ background: 'var(--glass-border)' }} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {['Google', 'GitHub'].map((p) => (
            <button key={p}
              className="glass rounded-xl py-2.5 text-sm font-medium transition-all hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}>{p}</button>
          ))}
        </div>

        <p className="mt-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Não tem conta?{' '}
          <Link to="/register" className="font-semibold" style={{ color: 'var(--primary-light)' }}>Cadastre-se</Link>
        </p>
      </div>
    </div>
  );
}
