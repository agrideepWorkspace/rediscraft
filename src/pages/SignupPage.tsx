import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ApiRequestError } from '../services/apiClient';

const signupSchema = z
  .object({
    fullName: z.string().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().email('Enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
    acceptedTerms: z.boolean().refine((v) => v === true, 'You must accept the terms to register'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type SignupValues = z.infer<typeof signupSchema>;

export function SignupPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { acceptedTerms: false },
  });

  const onSubmit = async (values: SignupValues) => {
    setServerError(null);
    try {
      await registerAccount(values.fullName, values.email, values.password, values.acceptedTerms);
      navigate('/events');
    } catch (err) {
      if (err instanceof ApiRequestError) setServerError(err.message);
      else setServerError('Could not complete registration. Please try again.');
    }
  };

  return (
    <div className="max-w-[520px] mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white rounded-[24px] border border-[#E7E7F3] p-7 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold font-display tracking-tight text-[#141526]">
            Create your TicketFlow account
          </h1>
          <p className="text-sm text-[#5D6178]">
            Reserve seats in real time and manage all your confirmed tickets in one place.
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
            <label htmlFor="signup-name" className="block text-xs font-semibold text-[#141526]">
              Full Name
            </label>
            <input
              id="signup-name"
              type="text"
              {...register('fullName')}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              placeholder="Alex Mercer"
            />
            {errors.fullName && <p className="text-xs text-[#DC2626]">{errors.fullName.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="block text-xs font-semibold text-[#141526]">
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              {...register('email')}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              placeholder="alex@example.com"
            />
            {errors.email && <p className="text-xs text-[#DC2626]">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-password" className="block text-xs font-semibold text-[#141526]">
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                {...register('password')}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
                placeholder="Minimum 8 characters"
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

          <div className="space-y-1.5">
            <label htmlFor="signup-confirm" className="block text-xs font-semibold text-[#141526]">
              Confirm Password
            </label>
            <input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              {...register('confirmPassword')}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              placeholder="Re-enter password"
            />
            {errors.confirmPassword && (
              <p className="text-xs text-[#DC2626]">{errors.confirmPassword.message}</p>
            )}
          </div>

          <div className="space-y-1">
            <label className="flex items-start gap-2.5 text-xs text-[#545870] cursor-pointer">
              <input
                type="checkbox"
                {...register('acceptedTerms')}
                className="mt-0.5 rounded border-[#C9C9DE] text-[#6453E8] focus:ring-[#6453E8]"
              />
              <span>
                I accept the TicketFlow Terms of Service and understand temporary holds expire after 5 minutes unless confirmed.
              </span>
            </label>
            {errors.acceptedTerms && (
              <p className="text-xs text-[#DC2626]">{errors.acceptedTerms.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 bg-[#6453E8] hover:bg-[#5342D6] disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            {isSubmitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#F0F0F8] text-center text-xs text-[#5D6178]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#6453E8] hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
