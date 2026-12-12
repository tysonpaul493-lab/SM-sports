'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { inrToPaise, paiseToInr } from '@sm-sports/shared';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'store' | 'roles' | '2fa' | 'audit'>('store');

  const [storeName, setStoreName] = useState('SM Sports');
  const [gstin, setGstin] = useState('');
  const [freeThresholdInr, setFreeThresholdInr] = useState('1999');
  const [flatShippingInr, setFlatShippingInr] = useState('99');
  const [codEnabled, setCodEnabled] = useState(true);
  const [savedMsg, setSavedMsg] = useState('');

  // 2FA state
  const [twoFaSecret, setTwoFaSecret] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaMsg, setTwoFaMsg] = useState('');

  const { data: settings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await adminApi.get('/admin/settings')).data,
  });

  const { data: roles } = useQuery<Array<{ id: string; name: string; slug: string; permissions: Array<{ permission: { slug: string } }>; _count: { users: number } }>>({
    queryKey: ['admin-roles'],
    queryFn: async () => (await adminApi.get('/admin/roles')).data,
  });

  const { data: staff } = useQuery<Array<{ id: string; email: string; firstName: string; lastName: string; twoFactorEnabled: boolean; role: { name: string; slug: string } }>>({
    queryKey: ['admin-staff'],
    queryFn: async () => (await adminApi.get('/admin/roles/staff')).data,
  });

  const { data: auditLogs } = useQuery<{ items: Array<{ id: string; actorEmail: string; actorRole: string; action: string; entityType: string; createdAt: string }> }>({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => (await adminApi.get('/admin/audit/logs')).data,
  });

  const { data: loginAudits } = useQuery<{ items: Array<{ id: string; email: string; portal: string; success: boolean; reason?: string; createdAt: string }> }>({
    queryKey: ['admin-login-audits'],
    queryFn: async () => (await adminApi.get('/admin/audit/logins')).data,
  });

  useEffect(() => {
    if (!settings) return;
    setStoreName(settings.storeName);
    setGstin(settings.gstin);
    setFreeThresholdInr(String(paiseToInr(settings.freeShippingThresholdPaise)));
    setFlatShippingInr(String(paiseToInr(settings.flatShippingPaise)));
    setCodEnabled(settings.codEnabled);
  }, [settings]);

  async function saveStore(e: React.FormEvent) {
    e.preventDefault();
    await adminApi.patch('/admin/settings', {
      storeName,
      gstin,
      freeShippingThresholdPaise: inrToPaise(Number(freeThresholdInr)),
      flatShippingPaise: inrToPaise(Number(flatShippingInr)),
      codEnabled,
    });
    setSavedMsg('Store, GST & shipping settings saved.');
    await qc.invalidateQueries({ queryKey: ['admin-settings'] });
  }

  return (
    <AdminShell
      title="Settings, GST, RBAC & Audit Logs"
      subtitle="Configure GSTIN, shipping thresholds, 8 admin roles, 2FA security, and immutable audit trails"
      actions={
        <div className="flex flex-wrap gap-1.5">
          {(['store', 'roles', '2fa', 'audit'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                tab === t ? 'bg-[#142E24] text-white' : 'bg-[#EFECE6] text-[#111815]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'store' ? (
        <form onSubmit={saveStore} className="max-w-xl space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-6">
          <h2 className="text-sm font-extrabold">Store, GST &amp; Shipping Configuration</h2>
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="font-bold text-[#646C68]">Store Name</label>
              <input value={storeName} onChange={(e) => setStoreName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3" />
            </div>
            <div>
              <label className="font-bold text-[#646C68]">Seller GSTIN</label>
              <input value={gstin} onChange={(e) => setGstin(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
            </div>
            <div>
              <label className="font-bold text-[#646C68]">Free Shipping Threshold (₹)</label>
              <input type="number" value={freeThresholdInr} onChange={(e) => setFreeThresholdInr(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
            </div>
            <div>
              <label className="font-bold text-[#646C68]">Flat Shipping Fee (₹)</label>
              <input type="number" value={flatShippingInr} onChange={(e) => setFlatShippingInr(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} className="h-4 w-4 accent-[#142E24]" />
            Enable Cash on Delivery (COD)
          </label>
          <button type="submit" className="rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer">
            Save Configuration
          </button>
          {savedMsg ? <p className="text-xs font-bold text-emerald-700">{savedMsg}</p> : null}
        </form>
      ) : null}

      {tab === 'roles' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <h2 className="text-sm font-extrabold">Admin &amp; Customer Roles ({roles?.length ?? 0})</h2>
            <div className="mt-3 divide-y divide-[#EFECE6] text-xs">
              {(roles ?? []).map((r) => (
                <div key={r.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#142E24]">{r.name} ({r.slug})</span>
                    <span className="font-mono text-[#646C68]">{r._count.users} user(s)</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#646C68]">
                    {r.permissions.map((p) => p.permission.slug).join(', ') || 'Storefront shopper'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <h2 className="text-sm font-extrabold">Active Staff Members</h2>
            <div className="mt-3 divide-y divide-[#EFECE6] text-xs">
              {(staff ?? []).map((u) => (
                <div key={u.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-bold">{u.firstName} {u.lastName}</p>
                    <p className="text-[#646C68]">{u.email}</p>
                  </div>
                  <span className="rounded-full bg-[#EFECE6] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#142E24]">
                    {u.role.slug}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {tab === '2fa' ? (
        <div className="max-w-md space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-6 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <ShieldCheck className="h-4 w-4 text-[#142E24]" /> Two-Factor Authentication (TOTP)
          </h2>
          <button
            type="button"
            onClick={async () => {
              const { data } = await adminApi.post('/auth/2fa/setup');
              setTwoFaSecret(data.secret);
            }}
            className="rounded-full bg-[#142E24] px-5 py-2 font-bold text-white cursor-pointer"
          >
            Generate 2FA Secret
          </button>
          {twoFaSecret ? (
            <div className="space-y-3 rounded-xl bg-[#F7F6F2] p-4">
              <p>Authenticator Secret: <strong className="font-mono">{twoFaSecret}</strong></p>
              <input
                value={twoFaCode}
                onChange={(e) => setTwoFaCode(e.target.value)}
                placeholder="Enter 6-digit TOTP code"
                className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 font-mono"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminApi.post('/auth/2fa/enable', { code: twoFaCode });
                    setTwoFaMsg('2FA enabled on your admin account.');
                  } catch {
                    setTwoFaMsg('Invalid verification code.');
                  }
                }}
                className="rounded-full bg-[#E85D2A] px-5 py-2 font-bold text-white cursor-pointer"
              >
                Verify &amp; Enable 2FA
              </button>
            </div>
          ) : null}
          {twoFaMsg ? <p className="font-bold text-emerald-700">{twoFaMsg}</p> : null}
        </div>
      ) : null}

      {tab === 'audit' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <h2 className="text-sm font-extrabold">Admin Action Audit Trail</h2>
            <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-[#EFECE6] text-xs">
              {(auditLogs?.items ?? []).map((l) => (
                <div key={l.id} className="py-2.5">
                  <p className="font-bold text-[#142E24]">{l.action} ({l.entityType})</p>
                  <p className="text-[#646C68]">
                    {l.actorEmail} ({l.actorRole}) · {new Date(l.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <h2 className="text-sm font-extrabold">Login Audit History</h2>
            <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-[#EFECE6] text-xs">
              {(loginAudits?.items ?? []).map((la) => (
                <div key={la.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold">{la.email} ({la.portal})</p>
                    <p className="text-[#646C68]">{new Date(la.createdAt).toLocaleString('en-IN')}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 font-bold ${la.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
                    {la.success ? 'SUCCESS' : la.reason ?? 'FAILED'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}
