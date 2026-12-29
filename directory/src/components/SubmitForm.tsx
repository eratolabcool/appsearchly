'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2, Lock, Sparkles, Star, Send, Upload, X } from 'lucide-react';

interface SubmitFormProps {
  categories: string[];
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_CLIENT_BYTES = 2 * 1024 * 1024;

export function SubmitForm({ categories }: SubmitFormProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(categories[0] ?? 'Productivity');
  const [tags, setTags] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [logoKey, setLogoKey] = useState<string | null>(null);
  const [imgUrl, setImgUrl] = useState('');
  const [screenshotKey, setScreenshotKey] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<'logo' | 'screenshot' | null>(null);
  const [uploadErrors, setUploadErrors] = useState<{ logo?: string; screenshot?: string }>({});
  const [websiteConfirm, setWebsiteConfirm] = useState(''); // Honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ slug: string; name: string; status: string } | null>(null);

  async function handleImageUpload(
    field: 'logo' | 'screenshot',
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadErrors((prev) => ({ ...prev, [field]: undefined }));

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setUploadErrors((prev) => ({
        ...prev,
        [field]: 'Only PNG, JPEG, or WebP images are allowed (no SVG).',
      }));
      return;
    }

    if (file.size > MAX_CLIENT_BYTES) {
      setUploadErrors((prev) => ({
        ...prev,
        [field]: 'Image exceeds maximum size of 2 MB.',
      }));
      return;
    }

    setUploadingField(field);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('website_confirm', websiteConfirm);

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (!response.ok || !data?.ok || !data?.url || !data?.key) {
        setUploadErrors((prev) => ({
          ...prev,
          [field]: data?.error || 'Image upload failed. You can paste an external https:// URL instead.',
        }));
        return;
      }

      if (field === 'logo') {
        setAvatarUrl(String(data.url));
        setLogoKey(String(data.key));
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.avatar_url;
          return next;
        });
      } else {
        setImgUrl(String(data.url));
        setScreenshotKey(String(data.key));
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.img_url;
          return next;
        });
      }
    } catch {
      setUploadErrors((prev) => ({
        ...prev,
        [field]: 'Network error while uploading image. You can paste an external https:// URL instead.',
      }));
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      const response = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          url,
          title,
          description,
          category,
          tags,
          submitted_email: submittedEmail,
          avatar_url: avatarUrl,
          img_url: imgUrl,
          logo_key: logoKey,
          screenshot_key: screenshotKey,
          plan_tier: 'free',
          website_confirm: websiteConfirm,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Could not submit your tool.');
        if (data.fieldErrors && typeof data.fieldErrors === 'object') {
          setFieldErrors(data.fieldErrors);
        }
        return;
      }

      setResult(data.submission);
    } catch {
      setError('Network error while submitting. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-2xl font-bold text-slate-900">Submission Received!</h2>
        <p className="mt-2 text-sm text-slate-600">
          <span className="font-semibold text-slate-900">{result.name}</span> has been queued with
          status{' '}
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
            {result.status}
          </span>
          . Once approved by an editor, it will appear at <code>/tools/{result.slug}</code>.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setName('');
              setUrl('');
              setTitle('');
              setDescription('');
              setTags('');
              setAvatarUrl('');
              setLogoKey(null);
              setImgUrl('');
              setScreenshotKey(null);
              setUploadErrors({});
            }}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:border-indigo-300"
          >
            Submit another tool
          </button>
          <Link
            href="/"
            className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Back to directory
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      noValidate
    >
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          {error}
        </div>
      ) : null}

      {/* Honeypot spam trap (visually hidden from real users) */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="website_confirm">Leave this field empty</label>
        <input
          id="website_confirm"
          name="website_confirm"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={websiteConfirm}
          onChange={(e) => setWebsiteConfirm(e.target.value)}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="block text-sm font-semibold text-slate-800">
            Tool / App Name <span className="text-rose-500">*</span>
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            placeholder="e.g. PromptCanvas"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          {fieldErrors.name ? <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p> : null}
        </div>

        <div>
          <label htmlFor="url" className="block text-sm font-semibold text-slate-800">
            Official URL <span className="text-rose-500">*</span>
          </label>
          <input
            id="url"
            name="url"
            type="url"
            required
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          {fieldErrors.url ? <p className="mt-1 text-xs text-rose-600">{fieldErrors.url}</p> : null}
        </div>
      </div>

      <div>
        <label htmlFor="title" className="block text-sm font-semibold text-slate-800">
          Short Title / Tagline <span className="text-rose-500">*</span>
        </label>
        <input
          id="title"
          name="title"
          type="text"
          required
          placeholder="A crisp one-line summary of what your tool does"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />
        {fieldErrors.title ? <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p> : null}
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-semibold text-slate-800">
          Description <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="description"
          name="description"
          required
          rows={4}
          placeholder="Describe key features, ideal users, and why it belongs on AppSearchly (min 20 characters)."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />
        {fieldErrors.description ? (
          <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="category" className="block text-sm font-semibold text-slate-800">
            Category <span className="text-rose-500">*</span>
          </label>
          <select
            id="category"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          {fieldErrors.category ? (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.category}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="tags" className="block text-sm font-semibold text-slate-800">
            Tags <span className="font-normal text-slate-400">(comma-separated)</span>
          </label>
          <input
            id="tags"
            name="tags"
            type="text"
            placeholder="AI, Automation, Developer"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
      </div>

      <div>
        <label htmlFor="submitted_email" className="block text-sm font-semibold text-slate-800">
          Contact Email <span className="text-rose-500">*</span>
        </label>
        <input
          id="submitted_email"
          name="submitted_email"
          type="email"
          required
          placeholder="you@company.com"
          value={submittedEmail}
          onChange={(e) => setSubmittedEmail(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />
        {fieldErrors.submitted_email ? (
          <p className="mt-1 text-xs text-rose-600">{fieldErrors.submitted_email}</p>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="avatar_url" className="block text-sm font-semibold text-slate-800">
              Logo <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition-colors">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploadingField === 'logo' ? 'Uploading...' : 'Upload file'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploadingField !== null}
                onChange={(e) => void handleImageUpload('logo', e)}
              />
            </label>
          </div>
          <input
            id="avatar_url"
            name="avatar_url"
            type="text"
            inputMode="url"
            placeholder="https://.../logo.png or upload PNG/JPG/WebP"
            value={avatarUrl}
            onChange={(e) => {
              setAvatarUrl(e.target.value);
              setLogoKey(null);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <p className="text-[11px] text-slate-500">
            Upload PNG, JPEG, or WebP (max 2 MB, no SVG) or paste an external https:// URL.
          </p>
          {logoKey ? (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800">
              <span className="truncate">Uploaded: {avatarUrl}</span>
              <button
                type="button"
                aria-label="Clear uploaded logo"
                onClick={() => {
                  setAvatarUrl('');
                  setLogoKey(null);
                }}
                className="ml-2 text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
          {uploadErrors.logo ? <p className="text-xs text-rose-600">{uploadErrors.logo}</p> : null}
          {fieldErrors.avatar_url ? (
            <p className="text-xs text-rose-600">{fieldErrors.avatar_url}</p>
          ) : null}
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="img_url" className="block text-sm font-semibold text-slate-800">
              Screenshot <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition-colors">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploadingField === 'screenshot' ? 'Uploading...' : 'Upload file'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploadingField !== null}
                onChange={(e) => void handleImageUpload('screenshot', e)}
              />
            </label>
          </div>
          <input
            id="img_url"
            name="img_url"
            type="text"
            inputMode="url"
            placeholder="https://.../preview.png or upload PNG/JPG/WebP"
            value={imgUrl}
            onChange={(e) => {
              setImgUrl(e.target.value);
              setScreenshotKey(null);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <p className="text-[11px] text-slate-500">
            Upload PNG, JPEG, or WebP (max 2 MB, no SVG) or paste an external https:// URL.
          </p>
          {screenshotKey ? (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800">
              <span className="truncate">Uploaded: {imgUrl}</span>
              <button
                type="button"
                aria-label="Clear uploaded screenshot"
                onClick={() => {
                  setImgUrl('');
                  setScreenshotKey(null);
                }}
                className="ml-2 text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
          {uploadErrors.screenshot ? (
            <p className="text-xs text-rose-600">{uploadErrors.screenshot}</p>
          ) : null}
          {fieldErrors.img_url ? (
            <p className="text-xs text-rose-600">{fieldErrors.img_url}</p>
          ) : null}
        </div>
      </div>

      {/* Plan Tier Preview */}
      <div className="border-t border-slate-100 pt-6">
        <h2 className="text-sm font-semibold text-slate-800">Listing Plan</h2>
        <p className="mt-1 text-xs text-slate-500">
          All submissions currently enter our standard editorial review queue for free.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="relative flex cursor-pointer flex-col rounded-xl border-2 border-indigo-600 bg-indigo-50/40 p-4">
            <input
              type="radio"
              name="plan_tier_display"
              value="free"
              checked
              readOnly
              className="sr-only"
            />
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Free</span>
              <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                Selected
              </span>
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">$0</p>
            <p className="mt-2 text-xs text-slate-600">
              Standard directory listing, category page placement, and SEO detail page after review.
            </p>
          </label>

          <div
            aria-disabled="true"
            className="relative flex cursor-not-allowed flex-col rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 opacity-80"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                Featured
              </span>
              <Lock className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <p className="mt-2 text-xs font-semibold text-indigo-600">
              Coming Soon — paid plans activate after DR target
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Homepage featured strip placement and priority review badge. No payment collected yet.
            </p>
          </div>

          <div
            aria-disabled="true"
            className="relative flex cursor-not-allowed flex-col rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 opacity-80"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-600">
                <Star className="h-3.5 w-3.5 text-amber-400" />
                Sponsored
              </span>
              <Lock className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <p className="mt-2 text-xs font-semibold text-amber-700">
              Coming Soon — paid plans activate after DR target
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Top category slot with sponsored disclosure and outbound attribution. No payment
              collected yet.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-6">
        <button
          type="submit"
          disabled={submitting || uploadingField !== null}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors"
        >
          <Send className="h-4 w-4" />
          <span>{submitting ? 'Submitting...' : 'Submit for Review'}</span>
        </button>
      </div>
    </form>
  );
}
