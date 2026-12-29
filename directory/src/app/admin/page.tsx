import type { Metadata } from 'next';
import { AdminQueue } from '@/components/AdminQueue';

export const metadata: Metadata = {
  title: 'Admin Review Queue',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
          Admin Review Queue
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Review pending submissions, publish or reject listings, manage featured slots, plan
          tiers, and sort ordering.
        </p>
      </div>

      <AdminQueue />
    </div>
  );
}
