import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, Database, Radar, ArrowRight, ShieldAlert } from 'lucide-react';
import { buildCanonicalUrl } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Game Opportunity Radar',
  description:
    'Bridge page for AppSearchly Game Opportunity Radar — daily multi-source discovery powered by the standalone Cloudflare Cron Worker.',
  alternates: { canonical: buildCanonicalUrl('/radar') },
};

const SOURCES = ['Steam', 'Roblox', 'itch.io', 'Cocrea', 'Playhop'];

export default function RadarBridgePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
          <Radar className="h-3.5 w-3.5" />
          <span>Radar Service Bridge</span>
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Game Opportunity Radar
        </h1>

        <p className="mt-4 text-base leading-relaxed text-slate-600">
          AppSearchly&apos;s daily Game Opportunity Radar continuously scans trending game releases,
          tracks velocity snapshots, evaluates SERP gaps, and dispatches the daily digest to the
          team&apos;s Feishu channel.
        </p>

        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Live radar data is served by the existing Worker</p>
              <p className="mt-1 text-amber-800">
                This directory scaffold intentionally preserves the <code>/radar</code> URL without
                spoofing remote <code>radar_snapshots</code> data. During cutover, route{' '}
                <code>appsearchly.com/radar*</code> to the standalone Cron/Radar Worker or connect a
                read-only Postgres endpoint.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Clock className="h-4 w-4 text-indigo-600" />
              <span>Cron Schedule (UTC)</span>
            </div>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
              <li>
                <code className="rounded bg-white px-1.5 py-0.5 text-xs text-slate-800">
                  0 0 * * *
                </code>{' '}
                — Daily directory checks
              </li>
              <li>
                <code className="rounded bg-white px-1.5 py-0.5 text-xs text-slate-800">
                  0 2 * * *
                </code>{' '}
                — Game Opportunity Radar scan
              </li>
              <li>
                <code className="rounded bg-white px-1.5 py-0.5 text-xs text-slate-800">
                  30 0 * * 1
                </code>{' '}
                — Weekly article cron
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Database className="h-4 w-4 text-indigo-600" />
              <span>Monitored Sources</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {SOURCES.map((source) => (
                <span
                  key={source}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
                >
                  {source}
                </span>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Data continuity preserved via <code>HYPERDRIVE</code> + <code>radar_snapshots</code>{' '}
              (35-day rolling retention).
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
          >
            <span>Explore the Directory</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/categories"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors"
          >
            <span>Browse Categories</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
