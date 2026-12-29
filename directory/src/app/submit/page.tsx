import type { Metadata } from 'next';
import { SubmitForm } from '@/components/SubmitForm';
import { buildCanonicalUrl } from '@/lib/seo';
import { getDirectoryRepository } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Submit a Tool',
  description: 'Submit your AI app, developer tool, or interactive product to AppSearchly.',
  alternates: { canonical: buildCanonicalUrl('/submit') },
};

export default async function SubmitPage() {
  const repo = await getDirectoryRepository();
  const categories = await repo.listCategories();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Submit Your Tool
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Share your app, AI tool, or game with the AppSearchly directory. Every submission is
          reviewed by an editor before going live.
        </p>
      </div>

      <SubmitForm categories={categories.map((c) => c.name)} />
    </div>
  );
}
