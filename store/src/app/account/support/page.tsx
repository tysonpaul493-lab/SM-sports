'use client';

import { useEffect, useState } from 'react';
import { AccountShell } from '@/components/account-shell';
import { api, extractStoreErrorMessage } from '@/lib/api';

interface TicketItem {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  status: string;
  createdAt: string;
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Order & Delivery');
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState('');

  function load() {
    api.get<TicketItem[]>('/support/tickets/my').then((r) => setTickets(r.data)).catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    try {
      await api.post('/support/tickets', { subject, category, message });
      setSubject('');
      setMessage('');
      setFeedback('Support ticket submitted.');
      load();
    } catch (err: unknown) {
      setErrorMsg(extractStoreErrorMessage(err, 'Could not submit support ticket.'));
    }
  }

  return (
    <AccountShell title="Customer Support">
      <form onSubmit={submitTicket} className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-6">
        <h2 className="text-sm font-extrabold">Open a Support Ticket</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
          >
            <option>Order &amp; Delivery</option>
            <option>Payment &amp; GST Invoice</option>
            <option>Warranty &amp; Replacement</option>
            <option>Product Sizing Help</option>
          </select>
        </div>
        <textarea
          required
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="How can our gear specialists help?"
          className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs"
        />
        {errorMsg ? <p className="text-xs text-red-600">{errorMsg}</p> : null}
        {feedback ? <p className="text-xs font-semibold text-emerald-700">{feedback}</p> : null}
        <button type="submit" className="rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer">
          Submit Ticket
        </button>
      </form>

      <div className="space-y-3">
        {tickets.map((t) => (
          <div key={t.id} className="flex items-center justify-between rounded-2xl border border-[#E2DFD7] bg-white p-4 text-xs">
            <div>
              <p className="font-mono font-bold text-[#142E24]">{t.ticketNumber}</p>
              <p className="mt-0.5 font-bold text-[#111815]">{t.subject}</p>
              <p className="text-[#646C68]">{t.category}</p>
            </div>
            <span className="rounded-full bg-[#EFECE6] px-3 py-1 font-bold text-[#142E24]">
              {t.status}
            </span>
          </div>
        ))}
      </div>
    </AccountShell>
  );
}
