'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, Trash2 } from 'lucide-react';
import { addressSchema, type AddressFormInput, type AddressInput } from '@sm-sports/validation';
import { AccountShell } from '@/components/account-shell';
import { api, extractStoreErrorMessage } from '@/lib/api';

interface AddressItem extends AddressInput {
  id: string;
}

export default function AddressesPage() {
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormInput, unknown, AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: { label: 'Home', country: 'India', isDefault: false },
  });

  function load() {
    api
      .get<AddressItem[]>('/users/me/addresses')
      .then((res) => setAddresses(res.data))
      .catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  async function onSubmit(data: AddressInput) {
    setFeedback('');
    setErrorMsg('');
    try {
      if (editingId) {
        await api.patch(`/users/me/addresses/${editingId}`, data);
        setEditingId(null);
        setFeedback('Address updated.');
      } else {
        await api.post('/users/me/addresses', data);
        setFeedback('Address saved.');
      }
      reset({
        label: 'Home',
        recipientName: '',
        phone: '',
        line1: '',
        line2: '',
        gstin: '',
        city: '',
        state: '',
        postalCode: '',
        country: 'India',
        isDefault: false,
      });
      load();
    } catch (err: unknown) {
      setErrorMsg(extractStoreErrorMessage(err, 'Could not save address.'));
    }
  }

  function startEdit(a: AddressItem) {
    setEditingId(a.id);
    setFeedback('');
    reset({
      label: a.label,
      recipientName: a.recipientName,
      phone: a.phone,
      line1: a.line1,
      line2: a.line2 ?? '',
      gstin: a.gstin ?? '',
      city: a.city,
      state: a.state,
      postalCode: a.postalCode,
      country: a.country || 'India',
      isDefault: Boolean(a.isDefault),
    });
  }

  async function remove(id: string) {
    setErrorMsg('');
    try {
      await api.delete(`/users/me/addresses/${id}`);
      if (editingId === id) {
        setEditingId(null);
      }
      load();
    } catch (err: unknown) {
      setErrorMsg(extractStoreErrorMessage(err, 'Could not delete address.'));
    }
  }

  return (
    <AccountShell title="Saved Delivery Addresses">
      <div className="grid gap-4 md:grid-cols-2">
        {addresses.map((a) => (
          <div key={a.id} className="flex justify-between rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <div className="text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#142E24] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  {a.label}
                </span>
                {a.isDefault ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Default
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-sm font-bold text-[#111815]">{a.recipientName}</p>
              <p className="mt-1 text-[#646C68]">
                {a.line1}
                {a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} - {a.postalCode}
              </p>
              <p className="mt-1 font-mono text-[#111815]">+91 {a.phone}</p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label="Edit address"
                onClick={() => startEdit(a)}
                className="h-8 p-1 text-[#646C68] hover:text-[#142E24] cursor-pointer"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Delete address"
                onClick={() => remove(a.id)}
                className="h-8 p-1 text-[#8A918D] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-6 sm:grid-cols-2">
        <div className="flex items-center justify-between sm:col-span-2">
          <h2 className="text-sm font-extrabold">
            {editingId ? 'Edit Saved Address' : 'Add New Address'}
          </h2>
          {editingId ? (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                reset({ label: 'Home', country: 'India', isDefault: false });
              }}
              className="text-xs font-bold text-[#E85D2A] underline cursor-pointer"
            >
              Cancel edit
            </button>
          ) : null}
        </div>
        <input {...register('label')} placeholder="Label (Home / Gym / Office)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('recipientName')} placeholder="Recipient Name" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('phone')} placeholder="10-digit Mobile" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('postalCode')} placeholder="6-digit PIN Code" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('line1')} placeholder="Street / Flat / Building" className="sm:col-span-2 h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('line2')} placeholder="Apartment / Area (optional)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('gstin')} placeholder="Company GSTIN (optional)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-mono" />
        <input {...register('city')} placeholder="City" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('state')} placeholder="State" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <label className="sm:col-span-2 flex items-center gap-2 text-xs text-[#454D49]">
          <input type="checkbox" {...register('isDefault')} className="accent-[#142E24]" />
          Set as default delivery address
        </label>
        {Object.values(errors)[0] ? (
          <p className="sm:col-span-2 text-xs text-red-600">{Object.values(errors)[0]?.message}</p>
        ) : null}
        {errorMsg ? (
          <p className="sm:col-span-2 text-xs text-red-600">{errorMsg}</p>
        ) : null}
        {feedback ? (
          <p className="sm:col-span-2 text-xs font-semibold text-emerald-700">{feedback}</p>
        ) : null}
        <button
          type="submit"
          disabled={isSubmitting}
          className="sm:col-span-2 w-fit rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer"
        >
          {editingId ? 'Update Address' : 'Save Address'}
        </button>
      </form>
    </AccountShell>
  );
}
