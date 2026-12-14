import Link from 'next/link';
import { serverFetch } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverImage: string;
  categoryTag: string;
  authorName: string;
  readMinutes: number;
}

export default async function JournalPage() {
  const articles = await serverFetch<ArticleItem[]>('/cms/articles', { revalidate: 120 });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
        SM Training Journal
      </p>
      <h1 className="mt-1 font-[var(--font-display)] text-4xl font-extrabold text-[#111815]">
        Sports Science, Gear Care &amp; Field Dispatches
      </h1>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {(articles ?? []).map((a) => (
          <Link
            key={a.id}
            href={`/journal/${a.slug}`}
            className="overflow-hidden rounded-2xl border border-[#E2DFD7] bg-white transition hover:shadow-lg"
          >
            <img
              src={a.coverImage || '/images/product-placeholder.svg'}
              alt={a.title}
              className="aspect-video w-full object-cover"
            />
            <div className="p-6">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E85D2A]">
                {a.categoryTag} · {a.readMinutes} min read
              </span>
              <h2 className="mt-2 text-lg font-extrabold text-[#111815]">{a.title}</h2>
              <p className="mt-2 text-xs leading-relaxed text-[#646C68]">{a.excerpt}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
