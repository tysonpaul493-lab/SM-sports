'use client';

import { useEffect, useState } from 'react';
import { AccountShell } from '@/components/account-shell';
import { api } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

export default function AccountProfilePage() {
  const user = useCommerceStore((s) => s.user);
  const setSession = useCommerceStore((s) => s.setSession);
  const accessToken = useCommerceStore((s) => s.accessToken);
  const refreshToken = useCommerceStore((s) => s.refreshToken);

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [profileMsg, setProfileMsg] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    api.get('/users/me').then((res) => {
      setFirstName(res.data.firstName);
      setLastName(res.data.lastName);
      setPhone(res.data.phone ?? '');
    }).catch(() => {});
  }, [user?.id]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const { data } = await api.patch('/users/me', { firstName, lastName, phone: phone || undefined });
    if (user && accessToken && refreshToken) {
      setSession({
        user: { ...user, firstName: data.firstName, lastName: data.lastName, phone: data.phone },
        accessToken,
        refreshToken,
      });
    }
    setProfileMsg('Profile saved.');
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg('');
    try {
      await api.post('/users/me/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password updated successfully.');
    } catch {
      setPwMsg('Current password is incorrect.');
    }
  }

  return (
    <AccountShell title="Profile & Security">
      <div className="grid gap-6 md:grid-cols-2">
        <form
          onSubmit={saveProfile}
          className="space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-6"
        >
          <h2 className="text-sm font-extrabold">Personal Details</h2>
          <input
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="First Name"
            className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-sm"
          />
          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Last Name"
            className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit Phone"
            className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-sm"
          />
          <button
            type="submit"
            className="rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            Save Profile
          </button>
          {profileMsg ? <p className="text-xs font-semibold text-emerald-700">{profileMsg}</p> : null}
        </form>

        <form
          onSubmit={changePassword}
          className="space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-6"
        >
          <h2 className="text-sm font-extrabold">Change Password</h2>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current Password"
            className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (8+ chars)"
            className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-sm"
          />
          <button
            type="submit"
            className="rounded-full bg-[#E85D2A] px-6 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            Update Password
          </button>
          {pwMsg ? <p className="text-xs font-semibold text-[#142E24]">{pwMsg}</p> : null}
        </form>
      </div>
    </AccountShell>
  );
}
