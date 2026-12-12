'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { addressSchema, type AddressFormInput, type AddressInput } from '@sm-sports/validation';
import { AccountShell } from '@/components/account-shell';
import { api } from '@/lib/api';

interface AddressItem extends AddressInput {
  id: string;
}

export default function AddressesPage() {
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const { register, handleSubmit, reset, formState: { errors } } = useForm<AddressFormInput, unknown, AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: { label: 'Home', country: 'India', isDefault: false },
  });

  function load() {
    api.get<AddressItem[]>('/users/me/addresses').then((res) => setAddresses(res.data)).catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  async function onSubmit(data: AddressInput) {
    await api.post('/users/me/addresses', data);
    reset();
    load();
  }

  async function remove(id: string) {
    await api.delete(`/users/me/addresses/${id}`);
    load();
  }

  return (
    <AccountShell title="Saved Delivery Addresses">
      <div className="grid gap-4 md:grid-cols-2">
        {addresses.map((a) => (
          <div key={a.id} className="flex justify-between rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <div className="text-xs">
              <span className="rounded-full bg-[#142E24] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                {a.label}
              </span>
              <p className="mt-2 text-sm font-bold text-[#111815]">{a.recipientName}</p>
              <p className="mt-1 text-[#646C68]">
                {a.line1}, {a.city}, {a.state} - {a.postalCode}
              </p>
              <p className="mt-1 font-mono text-[#111815]">+91 {a.phone}</p>
            </div>
            <button type="button" onClick={() => remove(a.id)} className="h-8 text-[#8A918D] hover:text-red-600 cursor-pointer">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-6 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-extrabold">Add New Address</h2>
        <input {...register('label')} placeholder="Label (Home / Gym / Office)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('recipientName')} placeholder="Recipient Name" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('phone')} placeholder="10-digit Mobile" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('postalCode')} placeholder="6-digit PIN Code" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('line1')} placeholder="Street / Flat / Building" className="sm:col-span-2 h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('city')} placeholder="City" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <input {...register('state')} placeholder="State" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        {Object.values(errors)[0] ? (
          <p className="sm:col-span-2 text-xs text-red-600">{Object.values(errors)[0]?.message}</p>
        ) : null}
        <button type="submit" className="sm:col-span-2 w-fit rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer">
          Save Address
        </button>
      </form>
    </AccountShell>
  );
}
