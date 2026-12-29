import { NextResponse } from 'next/server';
import { getClientIp, submitRateLimiter } from '@/lib/rate-limit';
import { getDirectoryRepository } from '@/lib/storage';
import { validateSubmission } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = submitRateLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many submissions from this IP. Please try again later.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const repo = await getDirectoryRepository();
  const categories = await repo.listCategories();
  const validCategoryNames = categories.map((c) => c.name);

  const validation = validateSubmission(body, validCategoryNames);
  if (!validation.ok) {
    if (validation.isSpam) {
      // Return a generic 400 without exposing honeypot internals
      return NextResponse.json({ error: 'Submission could not be accepted.' }, { status: 400 });
    }
    return NextResponse.json(
      { error: validation.error, fieldErrors: validation.fieldErrors },
      { status: 400 }
    );
  }

  const created = await repo.createPendingSubmission(validation.data, validation.slug);
  if (!created.ok) {
    return NextResponse.json(
      {
        error: created.error,
        reason: created.reason,
        existingSlug: created.existingSlug,
      },
      { status: 409 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      submission: {
        id: created.project.id,
        slug: created.project.slug,
        name: created.project.name,
        status: created.project.status,
        plan_tier: created.project.plan_tier,
        created_at: created.project.created_at,
      },
      message: 'Submission received and queued for editorial review.',
    },
    { status: 201 }
  );
}
