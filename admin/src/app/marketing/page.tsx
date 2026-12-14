'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Star, Trash2 } from 'lucide-react';
import { useAdminFeedback } from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';

interface BannerRow {
  id: string;
  title: string;
  subtitle?: string | null;
  badgeText?: string | null;
  ctaText?: string | null;
  ctaLink?: string | null;
  imageUrl: string;
  placement: 'HERO_SLIDER' | 'CAMPAIGN_TOP' | 'MID_PROMO' | 'CATEGORY_SPOTLIGHT';
  sortOrder: number;
  isActive: boolean;
}

interface ArticleRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  categoryTag: string;
  authorName: string;
  readMinutes: number;
  isPublished: boolean;
}

interface TestimonialRow {
  id: string;
  authorName: string;
  authorRole: string;
  sport: string;
  quote: string;
  rating: number;
  isActive: boolean;
}

interface NewsletterRow {
  id: string;
  email: string;
  isActive: boolean;
  createdAt: string;
}

export default function AdminMarketingPage() {
  const qc = useQueryClient();
  const { showToast } = useAdminFeedback();
  const [tab, setTab] = useState<
    'banners' | 'articles' | 'testimonials' | 'newsletter' | 'reviews' | 'tickets' | 'notifications'
  >('banners');

  // Banner state
  const [editBannerId, setEditBannerId] = useState<string | null>(null);
  const [bTitle, setBTitle] = useState('');
  const [bSub, setBSub] = useState('');
  const [bBadge, setBBadge] = useState('');
  const [bCtaText, setBCtaText] = useState('Shop Now');
  const [bCtaLink, setBCtaLink] = useState('/shop');
  const [bImg, setBImg] = useState('');
  const [bPlacement, setBPlacement] = useState<BannerRow['placement']>('HERO_SLIDER');
  const [bActive, setBActive] = useState(true);

  // Article state
  const [editArticleId, setEditArticleId] = useState<string | null>(null);
  const [aTitle, setATitle] = useState('');
  const [aSlug, setASlug] = useState('');
  const [aExcerpt, setAExcerpt] = useState('');
  const [aContent, setAContent] = useState('');
  const [aCover, setACover] = useState('');
  const [aCategoryTag, setACategoryTag] = useState('Gear Science');
  const [aAuthor, setAAuthor] = useState('');
  const [aMinutes, setAMinutes] = useState('5');
  const [aPublished, setAPublished] = useState(true);

  // Testimonial state
  const [tAuthor, setTAuthor] = useState('');
  const [tRole, setTRole] = useState('');
  const [tSport, setTSport] = useState('');
  const [tQuote, setTQuote] = useState('');
  const [tRating, setTRating] = useState('5');

  // Tickets reply state
  const [ticketReplies, setTicketReplies] = useState<Record<string, { status: string; reply: string }>>({});

  // Notification state
  const [nTitle, setNTitle] = useState('');
  const [nMsg, setNMsg] = useState('');

  const { data: banners } = useQuery<BannerRow[]>({
    queryKey: ['admin-banners'],
    queryFn: async () => (await adminApi.get('/admin/cms/banners')).data,
  });

  const { data: articles } = useQuery<ArticleRow[]>({
    queryKey: ['admin-articles'],
    queryFn: async () => (await adminApi.get('/admin/cms/articles')).data,
  });

  const { data: testimonials } = useQuery<TestimonialRow[]>({
    queryKey: ['admin-testimonials'],
    queryFn: async () => (await adminApi.get('/admin/cms/testimonials')).data,
  });

  const { data: subscribers } = useQuery<NewsletterRow[]>({
    queryKey: ['admin-newsletter'],
    queryFn: async () => (await adminApi.get('/admin/newsletter')).data,
  });

  const { data: reviews } = useQuery<Array<{ id: string; rating: number; title: string; comment: string; isApproved: boolean; product: { name: string }; user: { email: string } }>>({
    queryKey: ['admin-reviews'],
    queryFn: async () => (await adminApi.get('/admin/reviews')).data,
  });

  const { data: tickets } = useQuery<Array<{ id: string; ticketNumber: string; subject: string; status: string; user: { email: string } }>>({
    queryKey: ['admin-tickets'],
    queryFn: async () => (await adminApi.get('/admin/support/tickets')).data,
  });

  function resetBannerForm() {
    setEditBannerId(null);
    setBTitle('');
    setBSub('');
    setBBadge('');
    setBCtaText('Shop Now');
    setBCtaLink('/shop');
    setBImg('');
    setBPlacement('HERO_SLIDER');
    setBActive(true);
  }

  function resetArticleForm() {
    setEditArticleId(null);
    setATitle('');
    setASlug('');
    setAExcerpt('');
    setAContent('');
    setACover('');
    setACategoryTag('Gear Science');
    setAAuthor('');
    setAMinutes('5');
    setAPublished(true);
  }

  return (
    <AdminShell
      title="CMS, Banners, Journal & Engagement"
      subtitle="Manage hero & campaign banners, training journal articles, testimonials, newsletter subscribers, reviews, and support tickets"
      actions={
        <div className="flex flex-wrap gap-1.5">
          {(['banners', 'articles', 'testimonials', 'newsletter', 'reviews', 'tickets', 'notifications'] as const).map((t) => (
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
              try {
                const payload = {
                  title: bTitle,
                  subtitle: bSub || undefined,
                  badgeText: bBadge || undefined,
                  ctaText: bCtaText || undefined,
                  ctaLink: bCtaLink || undefined,
                  imageUrl: bImg,
                  placement: bPlacement,
                  isActive: bActive,
                };
                if (editBannerId) {
                  await adminApi.patch(`/admin/cms/banners/${editBannerId}`, payload);
                  showToast('Banner updated');
                } else {
                  await adminApi.post('/admin/cms/banners', payload);
                  showToast('Banner published');
                }
                resetBannerForm();
                await qc.invalidateQueries({ queryKey: ['admin-banners'] });
              } catch (err) {
                showToast(extractAdminErrorMessage(err, 'Failed to save banner'), 'error');
              }
            }}
            className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">
                {editBannerId ? 'Edit Banner' : 'Create Homepage / Campaign Banner'}
              </h2>
              {editBannerId ? (
                <button type="button" onClick={resetBannerForm} className="text-xs font-bold text-[#E85D2A] underline cursor-pointer">
                  Cancel edit
                </button>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input required value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Banner Title" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={bSub} onChange={(e) => setBSub(e.target.value)} placeholder="Subtitle" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={bBadge} onChange={(e) => setBBadge(e.target.value)} placeholder="Badge Text (e.g. MATCH DAY)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={bImg} onChange={(e) => setBImg(e.target.value)} placeholder="Banner Image URL (Cloudinary/HTTPS)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={bCtaText} onChange={(e) => setBCtaText(e.target.value)} placeholder="CTA Button Text" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={bCtaLink} onChange={(e) => setBCtaLink(e.target.value)} placeholder="CTA Link (/shop)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <select value={bPlacement} onChange={(e) => setBPlacement(e.target.value as BannerRow['placement'])} className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-bold">
                <option value="HERO_SLIDER">Hero Slider</option>
                <option value="CAMPAIGN_TOP">Campaign Banner</option>
                <option value="MID_PROMO">Mid Promo</option>
                <option value="CATEGORY_SPOTLIGHT">Category Spotlight</option>
              </select>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input type="checkbox" checked={bActive} onChange={(e) => setBActive(e.target.checked)} className="accent-[#142E24]" />
                Active on Storefront
              </label>
              <button type="submit" className="h-10 rounded-full bg-[#142E24] text-xs font-bold text-white cursor-pointer">
                {editBannerId ? 'Update Banner' : 'Publish Banner'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(banners ?? []).map((b) => (
              <div key={b.id} className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <img src={b.imageUrl || '/images/product-placeholder.svg'} alt={b.title} className="h-12 w-20 rounded-lg bg-[#F4F2EC] object-cover" />
                  <div>
                    <p className="font-bold">{b.title} {!b.isActive ? '(Inactive)' : ''}</p>
                    <p className="text-[#646C68]">{b.placement} · {b.ctaLink ?? '/shop'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Edit banner"
                    onClick={() => {
                      setEditBannerId(b.id);
                      setBTitle(b.title);
                      setBSub(b.subtitle ?? '');
                      setBBadge(b.badgeText ?? '');
                      setBCtaText(b.ctaText ?? '');
                      setBCtaLink(b.ctaLink ?? '/shop');
                      setBImg(b.imageUrl);
                      setBPlacement(b.placement);
                      setBActive(Boolean(b.isActive));
                    }}
                    className="text-[#646C68] hover:text-[#142E24] cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete banner"
                    onClick={async () => {
                      try {
                        await adminApi.delete(`/admin/cms/banners/${b.id}`);
                        await qc.invalidateQueries({ queryKey: ['admin-banners'] });
                        showToast('Banner deleted');
                      } catch (err) {
                        showToast(extractAdminErrorMessage(err, 'Failed to delete banner'), 'error');
                      }
                    }}
                    className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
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
              try {
                const payload = {
                  title: aTitle,
                  slug:
                    (aSlug || aTitle)
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, ''),
                  excerpt: aExcerpt,
                  content: aContent,
                  coverImage: aCover || '/images/product-placeholder.svg',
                  categoryTag: aCategoryTag,
                  authorName: aAuthor,
                  readMinutes: Number(aMinutes || 5),
                  isPublished: aPublished,
                };
                if (editArticleId) {
                  await adminApi.patch(`/admin/cms/articles/${editArticleId}`, payload);
                  showToast('Article updated');
                } else {
                  await adminApi.post('/admin/cms/articles', payload);
                  showToast('Article published');
                }
                resetArticleForm();
                await qc.invalidateQueries({ queryKey: ['admin-articles'] });
              } catch (err) {
                showToast(extractAdminErrorMessage(err, 'Failed to save article (check unique slug)'), 'error');
              }
            }}
            className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">
                {editArticleId ? 'Edit Training Journal Article' : 'Publish Training Journal Article'}
              </h2>
              {editArticleId ? (
                <button type="button" onClick={resetArticleForm} className="text-xs font-bold text-[#E85D2A] underline cursor-pointer">
                  Cancel edit
                </button>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input required value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="Article Title" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={aSlug} onChange={(e) => setASlug(e.target.value)} placeholder="URL Slug (auto if blank)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={aCategoryTag} onChange={(e) => setACategoryTag(e.target.value)} placeholder="Category Tag" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={aAuthor} onChange={(e) => setAAuthor(e.target.value)} placeholder="Author Name" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={aCover} onChange={(e) => setACover(e.target.value)} placeholder="Cover Image URL" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input type="number" min={1} value={aMinutes} onChange={(e) => setAMinutes(e.target.value)} placeholder="Read Minutes" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            </div>
            <input required value={aExcerpt} onChange={(e) => setAExcerpt(e.target.value)} placeholder="Short excerpt summary" className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            <textarea required rows={4} value={aContent} onChange={(e) => setAContent(e.target.value)} placeholder="Full article content..." className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs" />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input type="checkbox" checked={aPublished} onChange={(e) => setAPublished(e.target.checked)} className="accent-[#142E24]" />
                Published
              </label>
              <button type="submit" className="rounded-full bg-[#E85D2A] px-6 py-2 text-xs font-bold text-white cursor-pointer">
                {editArticleId ? 'Update Article' : 'Publish Article'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(articles ?? []).map((a) => (
              <div key={a.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="font-bold">{a.title} {!a.isPublished ? '(Draft)' : ''}</p>
                  <p className="text-[#646C68]">/{a.slug} · {a.categoryTag} · by {a.authorName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Edit article"
                    onClick={() => {
                      setEditArticleId(a.id);
                      setATitle(a.title);
                      setASlug(a.slug);
                      setAExcerpt(a.excerpt);
                      setAContent(a.content);
                      setACover(a.coverImage);
                      setACategoryTag(a.categoryTag);
                      setAAuthor(a.authorName);
                      setAMinutes(String(a.readMinutes));
                      setAPublished(Boolean(a.isPublished));
                    }}
                    className="text-[#646C68] hover:text-[#142E24] cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete article"
                    onClick={async () => {
                      try {
                        await adminApi.delete(`/admin/cms/articles/${a.id}`);
                        await qc.invalidateQueries({ queryKey: ['admin-articles'] });
                        showToast('Article deleted');
                      } catch (err) {
                        showToast(extractAdminErrorMessage(err, 'Failed to delete article'), 'error');
                      }
                    }}
                    className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'testimonials' ? (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await adminApi.post('/admin/cms/testimonials', {
                  authorName: tAuthor,
                  authorRole: tRole,
                  sport: tSport,
                  quote: tQuote,
                  rating: Number(tRating || 5),
                  isActive: true,
                });
                setTAuthor('');
                setTRole('');
                setTSport('');
                setTQuote('');
                await qc.invalidateQueries({ queryKey: ['admin-testimonials'] });
                showToast('Testimonial added');
              } catch (err) {
                showToast(extractAdminErrorMessage(err, 'Failed to save testimonial'), 'error');
              }
            }}
            className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5"
          >
            <h2 className="text-sm font-extrabold">Add Athlete / Club Testimonial</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <input required value={tAuthor} onChange={(e) => setTAuthor(e.target.value)} placeholder="Name" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={tRole} onChange={(e) => setTRole(e.target.value)} placeholder="Club / Role" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={tSport} onChange={(e) => setTSport(e.target.value)} placeholder="Sport" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <select value={tRating} onChange={(e) => setTRating(e.target.value)} className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-bold">
                <option value="5">5 Stars</option>
                <option value="4">4 Stars</option>
              </select>
            </div>
            <textarea required rows={2} value={tQuote} onChange={(e) => setTQuote(e.target.value)} placeholder="Verified quote..." className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs" />
            <button type="submit" className="rounded-full bg-[#142E24] px-6 py-2 text-xs font-bold text-white cursor-pointer">
              Save Testimonial
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(testimonials ?? []).map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="flex items-center gap-1.5 font-bold">
                    {t.authorName} · {t.authorRole} ({t.sport})
                    <span className="inline-flex items-center text-[#E85D2A]">
                      {t.rating} <Star className="ml-0.5 h-3 w-3 fill-current" />
                    </span>
                  </p>
                  <p className="mt-1 text-[#646C68]">&ldquo;{t.quote}&rdquo;</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.patch(`/admin/cms/testimonials/${t.id}`, { isActive: !t.isActive });
                        await qc.invalidateQueries({ queryKey: ['admin-testimonials'] });
                      } catch (err) {
                        showToast(extractAdminErrorMessage(err, 'Failed to update testimonial'), 'error');
                      }
                    }}
                    className={`rounded-full px-3 py-1 font-bold cursor-pointer ${
                      t.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-700'
                    }`}
                  >
                    {t.isActive ? 'Active' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.delete(`/admin/cms/testimonials/${t.id}`);
                        await qc.invalidateQueries({ queryKey: ['admin-testimonials'] });
                      } catch (err) {
                        showToast(extractAdminErrorMessage(err, 'Failed to delete testimonial'), 'error');
                      }
                    }}
                    className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'newsletter' ? (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
          <div className="p-4 font-extrabold text-[#142E24]">
            Newsletter Dispatch Subscribers ({(subscribers ?? []).length})
          </div>
          {(subscribers ?? []).map((s) => (
            <div key={s.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-bold">{s.email}</p>
                <p className="text-[#646C68]">Subscribed {new Date(s.createdAt).toLocaleDateString('en-IN')}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminApi.patch(`/admin/newsletter/${s.id}`, { isActive: !s.isActive });
                    await qc.invalidateQueries({ queryKey: ['admin-newsletter'] });
                  } catch (err) {
                    showToast(extractAdminErrorMessage(err, 'Failed to update subscriber'), 'error');
                  }
                }}
                className={`rounded-full px-3 py-1 font-bold cursor-pointer ${
                  s.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                }`}
              >
                {s.isActive ? 'Subscribed' : 'Unsubscribed'}
              </button>
            </div>
          ))}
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
                  try {
                    await adminApi.patch(`/admin/reviews/${r.id}`, { isApproved: !r.isApproved });
                    await qc.invalidateQueries({ queryKey: ['admin-reviews'] });
                  } catch (err) {
                    showToast(extractAdminErrorMessage(err, 'Failed to update review'), 'error');
                  }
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
          {(tickets ?? []).map((t) => {
            const draft = ticketReplies[t.id] ?? { status: t.status, reply: '' };
            return (
              <div key={t.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono font-bold text-[#142E24]">{t.ticketNumber}</p>
                    <p className="font-bold">{t.subject}</p>
                    <p className="text-[#646C68]">{t.user.email}</p>
                  </div>
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setTicketReplies((prev) => ({
                        ...prev,
                        [t.id]: { ...draft, status: e.target.value },
                      }))
                    }
                    className="h-8 rounded-lg border border-[#D4D0C7] px-2 font-bold"
                  >
                    {['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    value={draft.reply}
                    onChange={(e) =>
                      setTicketReplies((prev) => ({
                        ...prev,
                        [t.id]: { ...draft, reply: e.target.value },
                      }))
                    }
                    placeholder="Write support response..."
                    className="h-9 flex-1 rounded-xl border border-[#D4D0C7] px-3"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.patch(`/admin/support/tickets/${t.id}`, {
                          status: draft.status,
                          reply: draft.reply || undefined,
                        });
                        await qc.invalidateQueries({ queryKey: ['admin-tickets'] });
                        showToast(`Updated ${t.ticketNumber}`);
                      } catch (err) {
                        showToast(extractAdminErrorMessage(err, 'Failed to update ticket'), 'error');
                      }
                    }}
                    className="rounded-full bg-[#142E24] px-4 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Update Ticket
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {tab === 'notifications' ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await adminApi.post('/admin/notifications', {
                channel: 'IN_APP',
                type: 'CAMPAIGN',
                title: nTitle,
                message: nMsg,
              });
              setNTitle('');
              setNMsg('');
              showToast('In-app notification broadcast recorded');
            } catch (err) {
              showToast(extractAdminErrorMessage(err, 'Failed to send notification'), 'error');
            }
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
