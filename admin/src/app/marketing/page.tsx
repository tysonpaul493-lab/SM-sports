'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';

export default function AdminMarketingPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'banners' | 'articles' | 'reviews' | 'tickets' | 'notifications'>('banners');

  const [bTitle, setBTitle] = useState('');
  const [bSub, setBSub] = useState('');
  const [bImg, setBImg] = useState('/images/hero-alpine-run.jpg');

  const [aTitle, setATitle] = useState('');
  const [aSlug, setASlug] = useState('');
  const [aExcerpt, setAExcerpt] = useState('');
  const [aContent, setAContent] = useState('');

  const [nTitle, setNTitle] = useState('');
  const [nMsg, setNMsg] = useState('');

  const { data: banners } = useQuery<Array<{ id: string; title: string; placement: string; imageUrl: string }>>({
    queryKey: ['admin-banners'],
    queryFn: async () => (await adminApi.get('/admin/cms/banners')).data,
  });

  const { data: articles } = useQuery<Array<{ id: string; title: string; slug: string; categoryTag: string }>>({
    queryKey: ['admin-articles'],
    queryFn: async () => (await adminApi.get('/admin/cms/articles')).data,
  });

  const { data: reviews } = useQuery<Array<{ id: string; rating: number; title: string; comment: string; isApproved: boolean; product: { name: string }; user: { email: string } }>>({
    queryKey: ['admin-reviews'],
    queryFn: async () => (await adminApi.get('/admin/reviews')).data,
  });

  const { data: tickets } = useQuery<Array<{ id: string; ticketNumber: string; subject: string; status: string; user: { email: string } }>>({
    queryKey: ['admin-tickets'],
    queryFn: async () => (await adminApi.get('/admin/support/tickets')).data,
  });

  return (
    <AdminShell
      title="CMS, Banners, Reviews & Support"
      subtitle="Manage storefront hero banners, sports articles, athlete reviews, and customer tickets"
      actions={
        <div className="flex flex-wrap gap-1.5">
          {(['banners', 'articles', 'reviews', 'tickets', 'notifications'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize cursor-pointer ${
                tab === t ? 'bg-[#142E24] text-white' : 'bg-[#EFECE6] text-[#111815]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'banners' ? (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminApi.post('/admin/cms/banners', {
                title: bTitle,
                subtitle: bSub,
                imageUrl: bImg,
                placement: 'HERO_SLIDER',
              });
              setBTitle('');
              setBSub('');
              await qc.invalidateQueries({ queryKey: ['admin-banners'] });
            }}
            className="grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-4"
          >
            <input required value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Banner Title" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <input value={bSub} onChange={(e) => setBSub(e.target.value)} placeholder="Subtitle" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <input required value={bImg} onChange={(e) => setBImg(e.target.value)} placeholder="Image Path" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <button type="submit" className="h-10 rounded-full bg-[#142E24] text-xs font-bold text-white cursor-pointer">
              Publish Banner
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(banners ?? []).map((b) => (
              <div key={b.id} className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <img src={b.imageUrl} alt={b.title} className="h-12 w-20 rounded-lg object-cover" />
                  <div>
                    <p className="font-bold">{b.title}</p>
                    <p className="text-[#646C68]">{b.placement}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.delete(`/admin/cms/banners/${b.id}`);
                    await qc.invalidateQueries({ queryKey: ['admin-banners'] });
                  }}
                  className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'articles' ? (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminApi.post('/admin/cms/articles', {
                title: aTitle,
                slug: aSlug || aTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                excerpt: aExcerpt,
                content: aContent,
                coverImage: '/images/hero-alpine-run.jpg',
                categoryTag: 'Training Lab',
                authorName: 'SM Sports Editorial',
              });
              setATitle('');
              setASlug('');
              setAExcerpt('');
              setAContent('');
              await qc.invalidateQueries({ queryKey: ['admin-articles'] });
            }}
            className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <input required value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="Article Title" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={aSlug} onChange={(e) => setASlug(e.target.value)} placeholder="Slug" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            </div>
            <input required value={aExcerpt} onChange={(e) => setAExcerpt(e.target.value)} placeholder="Short Excerpt" className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <textarea required rows={3} value={aContent} onChange={(e) => setAContent(e.target.value)} placeholder="Article Body" className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs" />
            <button type="submit" className="rounded-full bg-[#E85D2A] px-6 py-2 text-xs font-bold text-white cursor-pointer">
              Publish Article
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(articles ?? []).map((a) => (
              <div key={a.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="font-bold">{a.title}</p>
                  <p className="text-[#646C68]">/{a.slug} · {a.categoryTag}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.delete(`/admin/cms/articles/${a.id}`);
                    await qc.invalidateQueries({ queryKey: ['admin-articles'] });
                  }}
                  className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'reviews' ? (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
          {(reviews ?? []).map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="font-bold">{r.product.name} — {r.rating}★ ({r.title})</p>
                <p className="text-[#646C68]">{r.comment} · by {r.user.email}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await adminApi.patch(`/admin/reviews/${r.id}`, { isApproved: !r.isApproved });
                  await qc.invalidateQueries({ queryKey: ['admin-reviews'] });
                }}
                className={`rounded-full px-3 py-1 font-bold cursor-pointer ${
                  r.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {r.isApproved ? 'Approved' : 'Hidden'}
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {tab === 'tickets' ? (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
          {(tickets ?? []).map((t) => (
            <div key={t.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-mono font-bold text-[#142E24]">{t.ticketNumber}</p>
                <p className="font-bold">{t.subject}</p>
                <p className="text-[#646C68]">{t.user.email}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await adminApi.patch(`/admin/support/tickets/${t.id}`, {
                    status: 'RESOLVED',
                    reply: 'Resolved by SM Sports Support',
                  });
                  await qc.invalidateQueries({ queryKey: ['admin-tickets'] });
                }}
                className="rounded-full bg-[#142E24] px-3.5 py-1.5 font-bold text-white cursor-pointer"
              >
                {t.status === 'RESOLVED' ? 'Resolved' : 'Mark Resolved'}
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {tab === 'notifications' ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await adminApi.post('/admin/notifications', {
              channel: 'IN_APP',
              type: 'CAMPAIGN',
              title: nTitle,
              message: nMsg,
            });
            setNTitle('');
            setNMsg('');
          }}
          className="max-w-lg space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-6"
        >
          <h2 className="text-sm font-extrabold">Broadcast Notification</h2>
          <input required value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="Notification Title" className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <textarea required rows={3} value={nMsg} onChange={(e) => setNMsg(e.target.value)} placeholder="Message" className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs" />
          <button type="submit" className="rounded-full bg-[#142E24] px-6 py-2 text-xs font-bold text-white cursor-pointer">
            Send Notification
          </button>
        </form>
      ) : null}
    </AdminShell>
  );
}
