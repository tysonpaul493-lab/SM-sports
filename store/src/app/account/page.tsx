'use client';

import { useEffect, useState } from 'react';
import { AccountShell } from '@/components/account-shell';
import { api, extractStoreErrorMessage } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';
import { getOptionalAdminUrl } from '@/lib/env';

const ADMIN_PORTAL_URL = getOptionalAdminUrl();

export default function AccountProfilePage() {
  const user = useCommerceStore((s) => s.user);
  const updateUser = useCommerceStore((s) => s.updateUser);

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [profileMsg, setProfileMsg] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    api.get('/users/me').then((res) => {
      setFirstName(res.data.firstName);
      setLastName(res.data.lastName);
      setPhone(res.data.phone ?? '');
      updateUser({
        firstName: res.data.firstName,
        lastName: res.data.lastName,
        phone: res.data.phone,
        isEmailVerified: Boolean(res.data.isEmailVerified),
      });
    }).catch(() => {});
  }, [user?.id, updateUser]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    try {
      const { data } = await api.patch('/users/me', { firstName, lastName, phone: phone || undefined });
      updateUser({
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
      });
      setProfileMsg('Profile saved.');
    } catch (err) {
      setProfileMsg(extractStoreErrorMessage(err, 'Failed to save profile details.'));
    }
  }

  async function resendVerification() {
    setVerifyMsg('');
    try {
      await api.post('/auth/resend-verification');
      setVerifyMsg('Verification email sent. Check your inbox.');
    } catch {
      setVerifyMsg('Could not send verification email right now.');
    }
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
      {user && !user.isEmailVerified ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
          <div>
            <p className="font-bold">Verify your email address ({user.email})</p>
            <p className="text-amber-800">
              Verified emails ensure reliable delivery and refund notifications.
            </p>
            {verifyMsg ? <p className="mt-1 font-semibold text-[#142E24]">{verifyMsg}</p> : null}
          </div>
          <button
            type="button"
            onClick={resendVerification}
            className="rounded-full bg-[#142E24] px-4 py-2 font-bold text-white hover:bg-[#D95D39] cursor-pointer"
          >
            Resend Verification Email
          </button>
        </div>
      ) : null}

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
            className="rounded-full bg-[#D95D39] px-6 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            Update Password
          </button>
          {pwMsg ? <p className="text-xs font-semibold text-[#142E24]">{pwMsg}</p> : null}
        </form>
      </div>

      {user && user.role !== 'CUSTOMER' && ADMIN_PORTAL_URL ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D4D0C7] bg-[#F7F6F2] p-5">
          <div>
            <p className="text-sm font-extrabold text-[#142E24]">Staff Operations Portal</p>
            <p className="text-xs text-[#646C68]">
              Signed in as {user.role}. Launch the connected SM Sports Admin Console.
            </p>
          </div>
          <a
            href={ADMIN_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-sheen inline-flex items-center gap-2 rounded-full bg-[#142E24] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#D95D39]"
          >
            Open Admin Console ↗
          </a>
        </div>
      ) : null}
    </AccountShell>
  );
}
