import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch, ApiRequestError } from '../services/apiClient';

const profileSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters').max(120),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    confirmNew: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmNew, {
    message: 'Passwords do not match',
    path: ['confirmNew'],
  });

export function AccountProfilePage() {
  const { user, refreshUser } = useAuth();
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [pwStatus, setPwStatus] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    values: { fullName: user?.fullName || '' },
  });

  const pwForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });

  const onSaveProfile = async (vals: z.infer<typeof profileSchema>) => {
    setProfileStatus(null);
    setProfileError(null);
    try {
      await apiFetch('/api/v1/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(vals),
      });
      await refreshUser();
      setProfileStatus('Profile name updated.');
    } catch (err) {
      setProfileError(err instanceof ApiRequestError ? err.message : 'Failed to update profile');
    }
  };

  const onChangePassword = async (vals: z.infer<typeof passwordSchema>) => {
    setPwStatus(null);
    setPwError(null);
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: vals.currentPassword,
          newPassword: vals.newPassword,
        }),
      });
      pwForm.reset();
      setPwStatus('Password updated successfully.');
    } catch (err) {
      setPwError(err instanceof ApiRequestError ? err.message : 'Could not change password');
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold font-display tracking-tight text-[#141526]">
            Account Profile
          </h1>
          <p className="text-sm text-[#5D6178]">Manage your display name, password, and booking history.</p>
        </div>
        <Link
          to="/account/bookings"
          className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl whitespace-nowrap"
        >
          View My Bookings
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Form */}
        <div className="bg-white rounded-[24px] border border-[#E7E7F3] p-6 space-y-5">
          <h2 className="text-lg font-bold font-display text-[#141526]">Personal Details</h2>
          {profileStatus && (
            <div className="p-3 rounded-xl bg-[#F0FDF4] text-xs text-[#15803D] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{profileStatus}</span>
            </div>
          )}
          {profileError && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] text-xs text-[#B91C1C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}
          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#141526]">Display Name</label>
              <input
                type="text"
                {...profileForm.register('fullName')}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              />
              {profileForm.formState.errors.fullName && (
                <p className="text-xs text-[#DC2626]">{profileForm.formState.errors.fullName.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#141526]">Email (Read-Only)</label>
              <input
                type="email"
                value={user.email}
                readOnly
                className="w-full px-3.5 py-2.5 text-sm bg-[#ECECF4] rounded-xl border border-[#E7E7F3] text-[#5D6178] cursor-not-allowed"
              />
            </div>
            <div className="text-xs text-[#7A7E96]">
              Role: <span className="font-semibold text-[#141526]">{user.role}</span>
            </div>
            <button
              type="submit"
              disabled={profileForm.formState.isSubmitting}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl cursor-pointer"
            >
              Save Changes
            </button>
          </form>
        </div>

        {/* Password Change Form */}
        <div className="bg-white rounded-[24px] border border-[#E7E7F3] p-6 space-y-5">
          <h2 className="text-lg font-bold font-display text-[#141526]">Security &amp; Password</h2>
          {pwStatus && (
            <div className="p-3 rounded-xl bg-[#F0FDF4] text-xs text-[#15803D] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{pwStatus}</span>
            </div>
          )}
          {pwError && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] text-xs text-[#B91C1C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{pwError}</span>
            </div>
          )}
          <form onSubmit={pwForm.handleSubmit(onChangePassword)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#141526]">Current Password</label>
              <input
                type="password"
                {...pwForm.register('currentPassword')}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#141526]">New Password</label>
              <input
                type="password"
                {...pwForm.register('newPassword')}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              />
              {pwForm.formState.errors.newPassword && (
                <p className="text-xs text-[#DC2626]">{pwForm.formState.errors.newPassword.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#141526]">Confirm New Password</label>
              <input
                type="password"
                {...pwForm.register('confirmNew')}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
              />
              {pwForm.formState.errors.confirmNew && (
                <p className="text-xs text-[#DC2626]">{pwForm.formState.errors.confirmNew.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={pwForm.formState.isSubmitting}
              className="px-5 py-2.5 text-xs font-semibold text-[#141526] bg-[#F0EEFE] hover:bg-[#E4E0FC] rounded-xl cursor-pointer"
            >
              Update Password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
