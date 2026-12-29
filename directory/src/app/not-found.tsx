import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
        Listing not found
      </h1>
      <p className="mt-3 text-base text-slate-600">
        The tool or page you&apos;re looking for doesn&apos;t exist or hasn&apos;t been published
        yet.
      </p>
      <div className="mt-8 flex items-center gap-3">
        <Link
          href="/"
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Back to Directory
        </Link>
        <Link
          href="/submit"
          className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-300"
        >
          Submit a Tool
        </Link>
      </div>
    </div>
  );
}
