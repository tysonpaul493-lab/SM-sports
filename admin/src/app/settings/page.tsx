'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldAlert, ShieldCheck, UserPlus } from 'lucide-react';
import { inrToPaise, paiseToInr, PERMISSION_SLUGS } from '@sm-sports/shared';
import { useAdminFeedback } from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';
import { useAdminAuthStore } from '@/store/admin-auth.store';

interface AdminSettingsResponse {
  storeName: string;
  legalName: string;
  gstin: string;
  pan?: string | null;
  supportEmail: string;
  supportPhone: string;
  addressLine1: string;
  city: string;
  state: string;
  stateCode: string;
  postalCode: string;
  freeShippingThresholdPaise: number;
  flatShippingPaise: number;
  defaultGstRateBps: number;
  invoicePrefix: string;
  orderPrefix: string;
  returnWindowDays: number;
  razorpayEnabled: boolean;
  codEnabled: boolean;
  codMaxOrderPaise: number;
  maintenanceMode: boolean;
  integrations?: {
    razorpayConfigured: boolean;
    razorpayWebhookConfigured: boolean;
    cloudinaryConfigured: boolean;
    resendConfigured: boolean;
    shiprocketConfigured: boolean;
  };
}

interface RoleRow {
  id: string;
  name: string;
  slug: string;
  permissions: Array<{ permission: { id: string; slug: string; module: string } }>;
  _count: { users: number };
}

interface PermissionRow {
  id: string;
  slug: string;
  description?: string | null;
  module: string;
}

interface StaffRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  twoFactorEnabled: boolean;
  role: { id: string; name: string; slug: string };
}

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const { showToast } = useAdminFeedback();
  const hasPermission = useAdminAuthStore((s) => s.hasPermission);
  const canWriteSettings = hasPermission(PERMISSION_SLUGS.SETTINGS_WRITE);
  const canManageRoles = hasPermission(PERMISSION_SLUGS.ROLES_MANAGE);
  const canReadAudit = hasPermission(PERMISSION_SLUGS.AUDIT_READ);
  const [tab, setTab] = useState<'store' | 'roles' | '2fa' | 'audit'>('store');

  // Store fields
  const [storeName, setStoreName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [stateCode, setStateCode] = useState('27');
  const [postalCode, setPostalCode] = useState('');
  const [freeThresholdInr, setFreeThresholdInr] = useState('1999');
  const [flatShippingInr, setFlatShippingInr] = useState('99');
  const [defaultGstRateBps, setDefaultGstRateBps] = useState('1800');
  const [invoicePrefix, setInvoicePrefix] = useState('SM-INV');
  const [orderPrefix, setOrderPrefix] = useState('SM');
  const [returnWindowDays, setReturnWindowDays] = useState('14');
  const [codMaxInr, setCodMaxInr] = useState('15000');
  const [codEnabled, setCodEnabled] = useState(true);
  const [razorpayEnabled, setRazorpayEnabled] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  // Roles & Staff state
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editingPermIds, setEditingPermIds] = useState<string[]>([]);
  const [staffEmail, setStaffEmail] = useState('');
  const [staffFirst, setStaffFirst] = useState('');
  const [staffLast, setStaffLast] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRoleId, setStaffRoleId] = useState('');

  // 2FA state
  const [twoFaSecret, setTwoFaSecret] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaMsg, setTwoFaMsg] = useState('');

  const { data: settings } = useQuery<AdminSettingsResponse>({
    queryKey: ['admin-settings'],
    enabled: canWriteSettings,
    queryFn: async () => (await adminApi.get('/admin/settings')).data,
  });

  const { data: roles } = useQuery<RoleRow[]>({
    queryKey: ['admin-roles'],
    enabled: canManageRoles,
    queryFn: async () => (await adminApi.get('/admin/roles')).data,
  });

  const { data: allPermissions } = useQuery<PermissionRow[]>({
    queryKey: ['admin-permissions'],
    enabled: canManageRoles,
    queryFn: async () => (await adminApi.get('/admin/roles/permissions')).data,
  });

  const { data: staff } = useQuery<StaffRow[]>({
    queryKey: ['admin-staff'],
    enabled: canManageRoles,
    queryFn: async () => (await adminApi.get('/admin/roles/staff')).data,
  });

  const { data: auditLogs } = useQuery<{ items: Array<{ id: string; actorEmail: string; actorRole: string; action: string; entityType: string; createdAt: string }> }>({
    queryKey: ['admin-audit-logs'],
    enabled: canReadAudit,
    queryFn: async () => (await adminApi.get('/admin/audit/logs')).data,
  });

  const { data: loginAudits } = useQuery<{ items: Array<{ id: string; email: string; portal: string; success: boolean; reason?: string; createdAt: string }> }>({
    queryKey: ['admin-login-audits'],
    enabled: canReadAudit,
    queryFn: async () => (await adminApi.get('/admin/audit/logins')).data,
  });

  useEffect(() => {
    if (!settings) return;
    setStoreName(settings.storeName ?? '');
    setLegalName(settings.legalName ?? '');
    setGstin(settings.gstin ?? '');
    setPan(settings.pan ?? '');
    setSupportEmail(settings.supportEmail ?? '');
    setSupportPhone(settings.supportPhone ?? '');
    setAddressLine1(settings.addressLine1 ?? '');
    setCity(settings.city ?? '');
    setState(settings.state ?? '');
    setStateCode(settings.stateCode ?? '27');
    setPostalCode(settings.postalCode ?? '');
    setFreeThresholdInr(String(paiseToInr(settings.freeShippingThresholdPaise)));
    setFlatShippingInr(String(paiseToInr(settings.flatShippingPaise)));
    setDefaultGstRateBps(String(settings.defaultGstRateBps ?? 1800));
    setInvoicePrefix(settings.invoicePrefix ?? 'SM-INV');
    setOrderPrefix(settings.orderPrefix ?? 'SM');
    setReturnWindowDays(String(settings.returnWindowDays ?? 14));
    setCodMaxInr(String(paiseToInr(settings.codMaxOrderPaise ?? 1500000)));
    setCodEnabled(Boolean(settings.codEnabled));
    setRazorpayEnabled(Boolean(settings.razorpayEnabled));
    setMaintenanceMode(Boolean(settings.maintenanceMode));
  }, [settings]);

  async function saveStore(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminApi.patch('/admin/settings', {
        storeName,
        legalName,
        gstin,
        pan: pan || undefined,
        supportEmail,
        supportPhone,
        addressLine1,
        city,
        state,
        stateCode,
        postalCode,
        freeShippingThresholdPaise: inrToPaise(Number(freeThresholdInr)),
        flatShippingPaise: inrToPaise(Number(flatShippingInr)),
        defaultGstRateBps: Number(defaultGstRateBps),
        invoicePrefix,
        orderPrefix,
        returnWindowDays: Number(returnWindowDays),
        codMaxOrderPaise: inrToPaise(Number(codMaxInr)),
        codEnabled,
        razorpayEnabled,
        maintenanceMode,
      });
      await qc.invalidateQueries({ queryKey: ['admin-settings'] });
      showToast('Store, GST & shipping settings saved');
    } catch {
      showToast('Failed to update settings', 'error');
    }
  }

  async function saveRolePermissions() {
    if (!editingRoleId) return;
    try {
      await adminApi.patch(`/admin/roles/${editingRoleId}/permissions`, {
        permissionIds: editingPermIds,
      });
      setEditingRoleId(null);
      await qc.invalidateQueries({ queryKey: ['admin-roles'] });
      showToast('Role permissions updated');
    } catch {
      showToast('Failed to update role permissions', 'error');
    }
  }

  async function createStaffUser(e: React.FormEvent) {
    e.preventDefault();
    const targetRole = staffRoleId || roles?.find((r) => r.slug !== 'CUSTOMER')?.id;
    if (!targetRole) return;
    try {
      await adminApi.post('/admin/roles/staff', {
        email: staffEmail,
        firstName: staffFirst,
        lastName: staffLast,
        password: staffPassword,
        roleId: targetRole,
      });
      setStaffEmail('');
      setStaffFirst('');
      setStaffLast('');
      setStaffPassword('');
      await qc.invalidateQueries({ queryKey: ['admin-staff'] });
      await qc.invalidateQueries({ queryKey: ['admin-roles'] });
      showToast('Staff account provisioned');
    } catch {
      showToast('Could not create staff user (check email uniqueness / role permissions)', 'error');
    }
  }

  const integrations = settings?.integrations;

  return (
    <AdminShell
      title="Settings, GST, RBAC & Audit Logs"
      subtitle="Configure store entity, GSTIN, integrations, RBAC permissions, 2FA security, and immutable audit trails"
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
        <div className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
          <form onSubmit={saveStore} className="space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-6">
            <h2 className="text-sm font-extrabold">Business Identity, GST &amp; Shipping</h2>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="font-bold text-[#646C68]">Store Name</label>
                <input value={storeName} onChange={(e) => setStoreName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Legal Business Name</label>
                <input value={legalName} onChange={(e) => setLegalName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Seller GSTIN</label>
                <input value={gstin} onChange={(e) => setGstin(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">PAN</label>
                <input value={pan} onChange={(e) => setPan(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Support Email</label>
                <input type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Support Phone</label>
                <input value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-[#646C68]">Business Address Line 1</label>
                <input value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">City</label>
                <input value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input value={state} onChange={(e) => setState(e.target.value)} placeholder="State" className="mt-5 h-10 rounded-xl border border-[#D4D0C7] px-2.5" />
                <input value={stateCode} onChange={(e) => setStateCode(e.target.value)} placeholder="Code" className="mt-5 h-10 rounded-xl border border-[#D4D0C7] px-2.5 font-mono" />
                <input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="PIN" className="mt-5 h-10 rounded-xl border border-[#D4D0C7] px-2.5 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Free Shipping Threshold (₹)</label>
                <input type="number" value={freeThresholdInr} onChange={(e) => setFreeThresholdInr(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Flat Shipping Fee (₹)</label>
                <input type="number" value={flatShippingInr} onChange={(e) => setFlatShippingInr(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">COD Max Limit (₹)</label>
                <input type="number" value={codMaxInr} onChange={(e) => setCodMaxInr(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Return Window (Days)</label>
                <input type="number" min={1} value={returnWindowDays} onChange={(e) => setReturnWindowDays(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Order Prefix</label>
                <input value={orderPrefix} onChange={(e) => setOrderPrefix(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
              <div>
                <label className="font-bold text-[#646C68]">Invoice Prefix</label>
                <input value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#D4D0C7] px-3 font-mono" />
              </div>
            </div>
            <div className="flex flex-wrap gap-5 text-xs font-bold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={razorpayEnabled} onChange={(e) => setRazorpayEnabled(e.target.checked)} className="h-4 w-4 accent-[#142E24]" />
                Enable Razorpay Payments
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} className="h-4 w-4 accent-[#142E24]" />
                Enable Cash on Delivery (COD)
              </label>
              <label className="flex items-center gap-2 text-red-700 cursor-pointer">
                <input type="checkbox" checked={maintenanceMode} onChange={(e) => setMaintenanceMode(e.target.checked)} className="h-4 w-4 accent-red-600" />
                Maintenance Mode
              </label>
            </div>
            <button type="submit" className="rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer">
              Save Configuration
            </button>
          </form>

          {/* Server Environment Integration Status */}
          <div className="h-fit space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-6 text-xs">
            <h2 className="text-sm font-extrabold">External Integration Readiness</h2>
            <p className="text-[#646C68]">
              Live verification from API server environment variables. Configure missing credentials in deployment environment secrets.
            </p>
            {[
              { label: 'Razorpay Checkout API', ready: integrations?.razorpayConfigured },
              { label: 'Razorpay Webhook Secret', ready: integrations?.razorpayWebhookConfigured },
              { label: 'Cloudinary Media Storage', ready: integrations?.cloudinaryConfigured },
              { label: 'Resend Transactional Email', ready: integrations?.resendConfigured },
              { label: 'Shiprocket Courier Dispatch', ready: integrations?.shiprocketConfigured },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between rounded-xl border border-[#EFECE6] p-3">
                <span className="font-bold text-[#111815]">{item.label}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                    item.ready
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {item.ready ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                  {item.ready ? 'Configured' : 'Not Configured'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'roles' ? (
        <div className="space-y-6">
          <form onSubmit={createStaffUser} className="grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-6">
            <h2 className="flex items-center gap-2 sm:col-span-6 text-sm font-extrabold">
              <UserPlus className="h-4 w-4 text-[#E85D2A]" /> Provision New Staff Member
            </h2>
            <input required value={staffFirst} onChange={(e) => setStaffFirst(e.target.value)} placeholder="First Name" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <input required value={staffLast} onChange={(e) => setStaffLast(e.target.value)} placeholder="Last Name" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <input required type="email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="Staff Email" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <input required type="password" minLength={10} value={staffPassword} onChange={(e) => setStaffPassword(e.target.value)} placeholder="Temp Password (10+)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <select
              value={staffRoleId || roles?.find((r) => r.slug !== 'CUSTOMER')?.id || ''}
              onChange={(e) => setStaffRoleId(e.target.value)}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-bold"
            >
              {(roles ?? [])
                .filter((r) => r.slug !== 'CUSTOMER')
                .map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
            </select>
            <button type="submit" className="h-10 rounded-full bg-[#E85D2A] text-xs font-bold text-white cursor-pointer">
              Add Staff
            </button>
          </form>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
              <h2 className="text-sm font-extrabold">Roles &amp; Permission Matrix ({roles?.length ?? 0})</h2>
              <div className="mt-3 divide-y divide-[#EFECE6] text-xs">
                {(roles ?? []).map((r) => (
                  <div key={r.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-[#142E24]">{r.name} ({r.slug})</span>
                        <span className="ml-2 font-mono text-[#646C68]">{r._count.users} user(s)</span>
                      </div>
                      {r.slug !== 'CUSTOMER' ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingRoleId === r.id) {
                              setEditingRoleId(null);
                            } else {
                              setEditingRoleId(r.id);
                              setEditingPermIds(r.permissions.map((p) => p.permission.id));
                            }
                          }}
                          className="rounded-full border border-[#D4D0C7] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          {editingRoleId === r.id ? 'Close' : 'Edit Permissions'}
                        </button>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-[#646C68]">
                      {r.permissions.map((p) => p.permission.slug).join(', ') || 'Storefront shopper'}
                    </p>
                    {editingRoleId === r.id ? (
                      <div className="rounded-xl bg-[#F7F6F2] p-3 space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          {(allPermissions ?? []).map((perm) => {
                            const checked = editingPermIds.includes(perm.id);
                            return (
                              <label key={perm.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setEditingPermIds((prev) =>
                                      checked ? prev.filter((id) => id !== perm.id) : [...prev, perm.id],
                                    )
                                  }
                                  className="accent-[#142E24]"
                                />
                                <span>{perm.slug}</span>
                              </label>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={saveRolePermissions}
                          className="rounded-full bg-[#142E24] px-4 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Save Permissions
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
              <h2 className="text-sm font-extrabold">Admin Portal Staff ({staff?.length ?? 0})</h2>
              <div className="mt-3 divide-y divide-[#EFECE6] text-xs">
                {(staff ?? []).map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-bold">{u.firstName} {u.lastName}</p>
                      <p className="text-[#646C68]">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={u.role.id}
                        onChange={async (e) => {
                          try {
                            await adminApi.patch(`/admin/roles/staff/${u.id}/role`, {
                              roleId: e.target.value,
                            });
                            await qc.invalidateQueries({ queryKey: ['admin-staff'] });
                            showToast('Staff role updated');
                          } catch {
                            showToast('Insufficient privileges or self-change blocked', 'error');
                          }
                        }}
                        className="h-8 rounded-lg border border-[#D4D0C7] px-2 text-[11px] font-bold"
                      >
                        {(roles ?? [])
                          .filter((r) => r.slug !== 'CUSTOMER')
                          .map((r) => (
                            <option key={r.id} value={r.id}>{r.slug}</option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminApi.patch(`/admin/roles/staff/${u.id}/status`, {
                              isActive: !u.isActive,
                            });
                            await qc.invalidateQueries({ queryKey: ['admin-staff'] });
                            showToast(u.isActive ? 'Staff deactivated' : 'Staff activated');
                          } catch {
                            showToast('Cannot alter this staff account status', 'error');
                          }
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                          u.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {tab === '2fa' ? (
        <div className="max-w-md space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-6 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <ShieldCheck className="h-4 w-4 text-[#142E24]" /> Two-Factor Authentication (TOTP)
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const { data } = await adminApi.post('/auth/2fa/setup');
                  setTwoFaSecret(data.secret);
                  setTwoFaMsg('');
                } catch (err) {
                  showToast(extractAdminErrorMessage(err, 'Failed to generate 2FA secret'), 'error');
                }
              }}
              className="rounded-full bg-[#142E24] px-5 py-2 font-bold text-white cursor-pointer"
            >
              Generate 2FA Secret
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await adminApi.post('/auth/2fa/disable');
                  setTwoFaSecret('');
                  setTwoFaMsg('2FA disabled on your current account.');
                } catch (err) {
                  showToast(extractAdminErrorMessage(err, 'Failed to disable 2FA'), 'error');
                }
              }}
              className="rounded-full border border-red-200 px-4 py-2 font-bold text-red-600 cursor-pointer"
            >
              Disable 2FA
            </button>
          </div>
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
