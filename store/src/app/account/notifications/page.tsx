'use client';

import { useEffect, useState } from 'react';
import { AccountShell } from '@/components/account-shell';
import { api } from '@/lib/api';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);

  function load() {
    api.get<NotificationItem[]>('/notifications/my').then((r) => setItems(r.data)).catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <AccountShell title="Notifications">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={async () => {
            try {
              await api.patch('/notifications/my/read-all');
              load();
            } catch {
              // Ignore transient notification read error
            }
          }}
          className="rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold cursor-pointer"
        >
          Mark All Read
        </button>
      </div>
      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-[#646C68]">
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 text-xs ${
                n.isRead ? 'border-[#E2DFD7] bg-white' : 'border-[#142E24] bg-[#F4F2EC]'
              }`}
            >
              <div className="flex justify-between">
                <p className="font-bold text-[#111815]">{n.title}</p>
                <span className="text-[11px] text-[#646C68]">
                  {new Date(n.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>
              <p className="mt-1 text-[#454D49]">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </AccountShell>
  );
}
