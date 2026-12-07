import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../hooks/useAuth';
import { apiFetch, ApiRequestError } from '../services/apiClient';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login, loginDemoCustomer, claimAdmin } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/events';

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [forgotNotice, setForgotNotice] = useState(false);
  const [claimPassword, setClaimPassword] = useState('');
  const [claimEmail, setClaimEmail] = useState('admin@ticketflow.dev');
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  const { data: adminStatus } = useQuery<{ adminClaimed: boolean; envConfigured: boolean }>({
    queryKey: ['admin-status'],
    queryFn: () => apiFetch('/api/v1/auth/admin-status'),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      navigate(user.role === 'ADMIN' && redirectTo === '/events' ? '/admin' : redirectTo);
    } catch (err) {
      if (err instanceof ApiRequestError) setServerError(err.message);
      else setServerError('Sign in failed. Please check your credentials.');
    }
  };

  const handleDemoCustomer = async () => {
    setServerError(null);
    try {
      await loginDemoCustomer();
      navigate(redirectTo);
    } catch {
      setServerError('Could not start demo customer session.');
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    if (claimPassword.length < 8) {
      setClaimError('Admin password must be at least 8 characters.');
      return;
    }
    setClaiming(true);
    try {
      await claimAdmin('TicketFlow Admin', claimEmail, claimPassword);
      navigate('/admin');
    } catch (err) {
      setClaimError(err instanceof ApiRequestError ? err.message : 'Failed to initialize admin.');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 bg-white rounded-[24px] border border-[#E7E7F3] p-7 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold font-display tracking-tight text-[#141526]">
            Sign in to TicketFlow
          </h1>
          <p className="text-sm text-[#5D6178]">
            Access seat holds, checkout, and your verified booking history.
          </p>
        </div>

        {serverError && (
          <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-semibold text-[#141526]">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              placeholder="you@example.com"
            />
            {errors.email && <p className="text-xs text-[#DC2626]">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-semibold text-[#141526]">
                Password
              </label>
              <button
                type="button"
                onClick={() => setForgotNotice((v) => !v)}
                className="text-xs font-medium text-[#6453E8] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                {...register('password')}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
                placeholder="Enter your password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7088] hover:text-[#141526] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-[#DC2626]">{errors.password.message}</p>}
          </div>

          {forgotNotice && (
            <div className="p-3 rounded-xl bg-[#F7F7FC] border border-[#E7E7F3] text-xs text-[#545870]">
              Password recovery via email is disabled in this MVP. Create a new customer account or contact an administrator.
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 bg-[#6453E8] hover:bg-[#5342D6] disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#F0F0F8] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5D6178]">
          <span>
            New to TicketFlow?{' '}
            <Link to="/signup" className="font-semibold text-[#6453E8] hover:underline">
              Create an account
            </Link>
          </span>
          <button
            type="button"
            onClick={handleDemoCustomer}
            className="px-3.5 py-2 font-semibold text-[#141526] bg-[#F0EEFE] hover:bg-[#E4E0FC] rounded-xl transition-colors cursor-pointer"
          >
            Continue as Demo Customer
          </button>
        </div>
      </div>

      {/* First-Run Admin Claim Panel (or Admin Login Guidance) */}
      <div className="lg:col-span-5 bg-white rounded-[24px] border border-[#E7E7F3] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F0EEFE] text-[#6453E8] flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-bold font-display text-[#141526]">Admin Console Access</h2>
            <p className="text-xs text-[#5D6178]">Manage events, venues, and Redis Lab</p>
          </div>
        </div>

        {adminStatus && !adminStatus.adminClaimed && !adminStatus.envConfigured ? (
          <form onSubmit={handleClaimAdmin} className="space-y-3 pt-2 border-t border-[#F0F0F8]">
            <p className="text-xs text-[#545870] leading-relaxed">
              No admin password has been set in this preview yet. Claim the first Admin account by setting a password below (stored BCrypt-hashed on the server).
            </p>
            {claimError && (
              <div className="p-2.5 rounded-lg bg-[#FEF2F2] text-xs text-[#B91C1C]">{claimError}</div>
            )}
            <input
              type="email"
              value={claimEmail}
              onChange={(e) => setClaimEmail(e.target.value)}
              aria-label="Admin email"
              className="w-full px-3 py-2 text-xs bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:outline-none"
            />
            <input
              type="password"
              value={claimPassword}
              onChange={(e) => setClaimPassword(e.target.value)}
              placeholder="Choose admin password (8+ chars)"
              aria-label="Choose admin password"
              className="w-full px-3 py-2 text-xs bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:outline-none"
            />
            <button
              type="submit"
              disabled={claiming}
              className="w-full py-2.5 px-4 bg-[#141526] hover:bg-[#272942] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              {claiming ? 'Claiming Admin...' : 'Claim Admin Access'}
            </button>
          </form>
        ) : (
          <div className="text-xs text-[#545870] leading-relaxed pt-2 border-t border-[#F0F0F8]">
            Admin access is active. Sign in using your configured administrator email and password in the form on the left to unlock <span className="font-semibold text-[#141526]">/admin</span> and <span className="font-semibold text-[#141526]">/admin/redis</span>.
          </div>
        )}
      </div>
    </div>
  );
}
