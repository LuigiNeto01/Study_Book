import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/useAuthStore';
import { authService } from '@/services/authService';
import { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

const schema = z.object({
  name: z.string().min(2, 'Nome muito curto'),
  email: z.string().email('E-mail inválido'),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(128),
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: 'Senhas não coincidem',
  path: ['confirmPassword'],
});
type Values = z.infer<typeof schema>;

function passwordStrength(pw: string) {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}

export default function Register() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const [showPass, setShowPass] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
  });

  const pw = watch('password', '');
  const strength = passwordStrength(pw);
  const strengthColors = ['', '#ef4444', '#f97316', '#eab308', '#22c55e'];
  const strengthLabels = ['', 'Fraca', 'Razoável', 'Boa', 'Forte'];

  const onSubmit = async (data: Values) => {
    setServerError(null);
    try {
      const res = await authService.register(data.name, data.email, data.password);
      login(
        { id: res.user.id, name: res.user.name, email: res.user.email },
        res.token.access_token
      );
      toast.success('Conta criada! Bem-vindo 🎉');
      navigate('/chat');
    } catch (err: any) {
      setServerError(err.message ?? 'Erro ao criar conta.');
    }
  };

  return (
    <div
      className="dot-grid relative flex min-h-screen items-center justify-center px-4 py-12 overflow-hidden"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      <div className="glow-cyan"   style={{ top: '-80px', right: '10%' }} />
      <div className="glow-violet" style={{ bottom: '-60px', left: '5%' }} />

      <div className="glass relative z-10 w-full max-w-md rounded-2xl p-10 shadow-2xl"
        style={{ boxShadow: '0 32px 64px rgba(0,0,0,0.5)' }}>

        <div className="mb-6 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl font-display text-lg font-bold text-white"
            style={{ background: 'var(--gradient)' }}>SB</div>
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Criar sua conta</h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>Comece sua jornada de estudos com IA</p>
          </div>
        </div>

        {serverError && (
          <div className="mb-4 rounded-xl px-4 py-3 text-sm"
            style={{ background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.3)', color: '#f43f5e' }}>
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Nome</label>
            <input placeholder="Seu nome completo"
              className={`input-ghost w-full rounded-xl px-4 py-3 text-sm ${errors.name ? 'error-field' : ''}`}
              {...register('name')} />
            {errors.name && <p className="text-xs text-red-400">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>E-mail</label>
            <input type="email" placeholder="you@example.com"
              className={`input-ghost w-full rounded-xl px-4 py-3 text-sm ${errors.email ? 'error-field' : ''}`}
              {...register('email')} />
            {errors.email && <p className="text-xs text-red-400">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Senha</label>
            <div className="relative">
              <input type={showPass ? 'text' : 'password'} placeholder="••••••••"
                className={`input-ghost w-full rounded-xl px-4 py-3 pr-11 text-sm ${errors.password ? 'error-field' : ''}`}
                {...register('password')} />
              <button type="button" onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }}>
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {pw && (
              <div className="space-y-1">
                <div className="flex gap-1">
                  {[1,2,3,4].map((i) => (
                    <div key={i} className="h-1 flex-1 rounded-full transition-all"
                      style={{ backgroundColor: i <= strength ? strengthColors[strength] : 'var(--bg-high)' }} />
                  ))}
                </div>
                <p className="text-xs" style={{ color: strengthColors[strength] }}>{strengthLabels[strength]}</p>
              </div>
            )}
            {errors.password && <p className="text-xs text-red-400">{errors.password.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Confirmar Senha</label>
            <input type="password" placeholder="••••••••"
              className={`input-ghost w-full rounded-xl px-4 py-3 text-sm ${errors.confirmPassword ? 'error-field' : ''}`}
              {...register('confirmPassword')} />
            {errors.confirmPassword && <p className="text-xs text-red-400">{errors.confirmPassword.message}</p>}
          </div>

          <p className="text-xs" style={{ color: 'var(--text-subtle)' }}>
            Ao se cadastrar, você concorda com os{' '}
            <span style={{ color: 'var(--primary-light)' }} className="cursor-pointer hover:underline">Termos</span>{' '}
            e a{' '}
            <span style={{ color: 'var(--primary-light)' }} className="cursor-pointer hover:underline">Política de Privacidade</span>.
          </p>

          <button type="submit" disabled={isSubmitting}
            className="btn-gradient w-full rounded-full py-3 text-sm font-semibold flex items-center justify-center gap-2">
            {isSubmitting && <Loader2 size={16} className="animate-spin" />}
            {isSubmitting ? 'Criando conta...' : 'Criar Conta'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Já tem uma conta?{' '}
          <Link to="/login" className="font-semibold" style={{ color: 'var(--primary-light)' }}>Entrar</Link>
        </p>
      </div>
    </div>
  );
}
