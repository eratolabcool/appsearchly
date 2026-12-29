import { NextResponse } from 'next/server';
import { getCloudflareBindings } from '@/lib/cloudflare';
import { getR2PublicUrl } from '@/lib/config';
import { getClientIp, uploadRateLimiter } from '@/lib/rate-limit';
import { createR2MediaStorage, MAX_UPLOAD_BYTES } from '@/lib/storage/r2';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = uploadRateLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many uploads from this IP. Please try again later.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      }
    );
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    // Allow slight multipart boundary overhead above MAX_UPLOAD_BYTES
    if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES + 256 * 1024) {
      return NextResponse.json(
        { error: 'File exceeds maximum size of 2 MB.' },
        { status: 413 }
      );
    }
  }

  const bindings = await getCloudflareBindings();
  if (!bindings.MEDIA_BUCKET) {
    return NextResponse.json(
      {
        error:
          'Image uploads are unavailable because Cloudflare R2 binding "MEDIA_BUCKET" is not configured. You can paste an external https:// image URL instead.',
      },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Expected multipart/form-data upload payload.' },
      { status: 400 }
    );
  }

  // Honeypot trap — reject bots silently without revealing internals
  const honeypot =
    (typeof formData.get('website_confirm') === 'string'
      ? String(formData.get('website_confirm')).trim()
      : '') ||
    (typeof formData.get('company_fax') === 'string'
      ? String(formData.get('company_fax')).trim()
      : '');
  if (honeypot.length > 0) {
    return NextResponse.json({ error: 'Upload could not be accepted.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Missing image file field "file".' }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 });
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'File exceeds maximum size of 2 MB.' }, { status: 413 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const publicUrl = bindings.NEXT_PUBLIC_R2_PUBLIC_URL || getR2PublicUrl();
  const storage = createR2MediaStorage(bindings.MEDIA_BUCKET, publicUrl);
  const stored = await storage.putImage(file.type, bytes);

  if (!stored.ok) {
    return NextResponse.json({ error: stored.error }, { status: stored.status });
  }

  return NextResponse.json(
    {
      ok: true,
      key: stored.key,
      url: stored.url,
      contentType: stored.contentType,
      size: stored.size,
    },
    { status: 201 }
  );
}
