'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { PlanTier, Project, ProjectStatus } from '@/lib/types';
import { validateSafeHttpUrl } from '@/lib/validation';

type FilterStatus = 'all' | ProjectStatus;

const STATUS_BADGE: Record<ProjectStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  published: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export function AdminQueue() {
  const [tokenInput, setTokenInput] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterStatus>('pending');
  const [items, setItems] = useState<Project[]>([]);
  const [mode, setMode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [sortDrafts, setSortDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchItems = useCallback(async (activeToken: string, status: FilterStatus) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/submissions?status=${status}`, {
        headers: { Authorization: `Bearer ${activeToken}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401 || response.status === 503) {
          setToken(null);
        }
        setError(data.error || `Failed to load queue (${response.status}).`);
        return;
      }
      setMode(data.mode || null);
      setItems(Array.isArray(data.items) ? data.items : []);
      setSortDrafts(() => {
        const next: Record<string, string> = {};
        for (const item of data.items ?? []) {
          next[item.id] = String(item.sort ?? 0);
        }
        return next;
      });
    } catch {
      setError('Network error while contacting admin API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.sessionStorage.getItem('appsearchly_admin_token') : null;
    if (saved) {
      setToken(saved);
      void fetchItems(saved, filter);
    }
  }, [fetchItems, filter]);

  async function handleUnlock(event: FormEvent) {
    event.preventDefault();
    const trimmed = tokenInput.trim();
    if (!trimmed) return;
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('appsearchly_admin_token', trimmed);
    }
    setToken(trimmed);
    setTokenInput('');
    await fetchItems(trimmed, filter);
  }

  function handleLock() {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('appsearchly_admin_token');
    }
    setToken(null);
    setItems([]);
    setNotice(null);
  }

  async function patchItem(id: string, body: Record<string, unknown>, successMsg: string) {
    if (!token) return;
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/submissions', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, ...body }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Update failed.');
        return;
      }
      setNotice(successMsg);
      await fetchItems(token, filter);
    } catch {
      setError('Network error while updating listing.');
    } finally {
      setBusyId(null);
    }
  }

  if (!token) {
    return (
      <form
        onSubmit={handleUnlock}
        className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-center text-xl font-bold text-slate-900">Admin Token Required</h2>
        <p className="mt-2 text-center text-sm text-slate-500">
          Access is fail-closed and verified against the server&apos;s <code>ADMIN_TOKEN</code>{' '}
          environment variable.
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {error}
          </div>
        ) : null}

        <div className="mt-5">
          <label htmlFor="admin-token" className="sr-only">
            Admin Token
          </label>
          <input
            id="admin-token"
            type="password"
            required
            placeholder="Enter ADMIN_TOKEN"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <button
          type="submit"
          className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
        >
          Unlock Review Queue
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {(['pending', 'published', 'rejected', 'all'] as FilterStatus[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium capitalize transition-colors ${
                filter === status
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
          {mode ? (
            <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
              storage: {mode}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchItems(token, filter)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleLock}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Lock
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Loading listings...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No listings in the <strong>{filter}</strong> queue.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const busy = busyId === item.id;
            const safeUrl = validateSafeHttpUrl(item.url);
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{item.name}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset ${STATUS_BADGE[item.status]}`}
                      >
                        {item.status}
                      </span>
                      {item.is_featured ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          <Sparkles className="h-3 w-3" />
                          Featured
                        </span>
                      ) : null}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {item.category}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-700">{item.title}</p>
                    <p className="line-clamp-2 text-xs text-slate-500">{item.description}</p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                      <span>
                        Slug: <code className="text-slate-700">{item.slug}</code>
                      </span>
                      {safeUrl.ok ? (
                        <a
                          href={safeUrl.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                        >
                          {safeUrl.url} <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-rose-700">
                          Unsafe URL blocked
                        </span>
                      )}
                      {item.status === 'published' ? (
                        <Link
                          href={`/tools/${item.slug}`}
                          className="text-emerald-700 hover:underline"
                        >
                          View live page &rarr;
                        </Link>
                      ) : null}
                    </div>

                    {item.reject_reason ? (
                      <p className="pt-1 text-xs font-medium text-rose-600">
                        Reject reason: {item.reject_reason}
                      </p>
                    ) : null}
                  </div>

                  {/* Controls */}
                  <div className="flex flex-col gap-3 sm:min-w-[280px]">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.status !== 'published' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void patchItem(
                              item.id,
                              { status: 'published' },
                              `Approved "${item.name}". It is now visible on the directory and sitemap.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void patchItem(
                            item.id,
                            { is_featured: !item.is_featured },
                            `${item.is_featured ? 'Removed featured badge from' : 'Featured'} "${item.name}".`
                          )
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                          item.is_featured
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {item.is_featured ? 'Unfeature' : 'Feature'}
                      </button>

                      <select
                        aria-label={`Plan tier for ${item.name}`}
                        disabled={busy}
                        value={item.plan_tier}
                        onChange={(e) =>
                          void patchItem(
                            item.id,
                            { plan_tier: e.target.value as PlanTier },
                            `Updated plan tier for "${item.name}" to ${e.target.value}.`
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <option value="free">Tier: Free</option>
                        <option value="featured">Tier: Featured</option>
                        <option value="sponsored">Tier: Sponsored</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs text-slate-500" htmlFor={`sort-${item.id}`}>
                        Sort
                      </label>
                      <input
                        id={`sort-${item.id}`}
                        type="number"
                        value={sortDrafts[item.id] ?? String(item.sort)}
                        onChange={(e) =>
                          setSortDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void patchItem(
                            item.id,
                            { sort: Number(sortDrafts[item.id] ?? item.sort) },
                            `Updated sort order for "${item.name}".`
                          )
                        }
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Save
                      </button>
                    </div>

                    {item.status !== 'rejected' ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Reject reason (optional)"
                          value={rejectDrafts[item.id] ?? ''}
                          onChange={(e) =>
                            setRejectDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void patchItem(
                              item.id,
                              {
                                status: 'rejected',
                                reject_reason: rejectDrafts[item.id]?.trim() || 'Does not meet editorial guidelines.',
                              },
                              `Rejected "${item.name}".`
                            )
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
