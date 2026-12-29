import { getCloudflareBindings } from '@/lib/cloudflare';
import { createR2MediaStorage, validateMediaSegments } from '@/lib/storage/r2';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  const { key: segments } = await context.params;
  const validatedKey = validateMediaSegments(segments);
  if (!validatedKey) {
    return new Response('Invalid media key.', {
      status: 400,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  }

  const bindings = await getCloudflareBindings();
  if (!bindings.MEDIA_BUCKET) {
    return new Response('Media storage is not configured.', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  }

  const storage = createR2MediaStorage(bindings.MEDIA_BUCKET);
  const result = await storage.getImage(validatedKey);
  if (!result.ok) {
    return new Response(result.status === 404 ? 'Not found.' : 'Invalid media key.', {
      status: result.status,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  }

  const headers = new Headers({
    'Content-Type': result.contentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });
  if (typeof result.size === 'number' && Number.isFinite(result.size)) {
    headers.set('Content-Length', String(result.size));
  }
  if (result.etag) {
    headers.set('ETag', result.etag);
  }

  return new Response(result.body, {
    status: 200,
    headers,
  });
}
