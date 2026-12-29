import { NextResponse } from 'next/server';
import { getDirectoryRepository } from '@/lib/storage';
import { resolveOutboundTarget } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (!slug || typeof slug !== 'string') {
    return NextResponse.json({ error: 'Invalid tool slug.' }, { status: 400 });
  }

  const repo = await getDirectoryRepository();
  const project = await repo.getPublishedProjectBySlug(slug);
  if (!project) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const target = resolveOutboundTarget(project);
  if (!target) {
    return NextResponse.json(
      { error: 'Outbound destination URL is missing or uses an unsupported scheme.' },
      { status: 400 }
    );
  }

  const response = NextResponse.redirect(target.url, 302);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}
