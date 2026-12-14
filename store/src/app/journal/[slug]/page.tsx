import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverFetch } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

interface ArticleDetail {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  categoryTag: string;
  authorName: string;
  readMinutes: number;
  publishedAt: string;
}

export default async function ArticlePage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const article = await serverFetch<ArticleDetail>(`/cms/articles/${slug}`, {
    revalidate: 120,
  });
  if (!article) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <Link href="/journal" className="text-xs font-bold text-[#E85D2A]">
        ← Back to Training Journal
      </Link>
      <p className="mt-4 text-xs font-bold uppercase tracking-widest text-[#142E24]">
        {article.categoryTag} · {article.readMinutes} min read
      </p>
      <h1 className="mt-2 font-[var(--font-display)] text-4xl font-extrabold leading-tight text-[#111815]">
        {article.title}
      </h1>
      <p className="mt-3 text-xs font-semibold text-[#646C68]">
        By {article.authorName} · {new Date(article.publishedAt).toLocaleDateString('en-IN')}
      </p>
      <img
        src={article.coverImage || '/images/product-placeholder.svg'}
        alt={article.title}
        className="mt-8 aspect-video w-full rounded-3xl object-cover"
      />
      <div className="mt-8 space-y-4 text-base leading-relaxed text-[#2C3330]">
        <p className="font-semibold text-[#111815]">{article.excerpt}</p>
        <p className="whitespace-pre-line">{article.content}</p>
      </div>
    </article>
  );
}
