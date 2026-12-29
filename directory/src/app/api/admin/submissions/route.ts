import { NextResponse } from 'next/server';
import { extractAdminToken, verifyAdminToken } from '@/lib/auth';
import { getDirectoryRepository } from '@/lib/storage';
import type { AdminUpdatePayload, ProjectStatus } from '@/lib/types';
import { isValidPlanTier, isValidProjectStatus } from '@/lib/validation';

export const dynamic = 'force-dynamic';

function requireAdmin(request: Request) {
  const token = extractAdminToken(request);
  const check = verifyAdminToken(token);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }
  return null;
}

export async function GET(request: Request) {
  const authError = requireAdmin(request);
  if (authError) return authError;

  const url = new URL(request.url);
  const statusParam = url.searchParams.get('status')?.trim().toLowerCase() || 'all';
  const status: ProjectStatus | 'all' = isValidProjectStatus(statusParam) ? statusParam : 'all';

  const repo = await getDirectoryRepository();
  const items = await repo.listAllProjectsForAdmin(status);
  const counts = {
    all: items.length,
    pending: items.filter((i) => i.status === 'pending').length,
    published: items.filter((i) => i.status === 'published').length,
    rejected: items.filter((i) => i.status === 'rejected').length,
  };

  return NextResponse.json({
    ok: true,
    mode: repo.mode,
    status,
    counts,
    items,
  });
}

export async function PATCH(request: Request) {
  const authError = requireAdmin(request);
  if (authError) return authError;

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return NextResponse.json({ error: 'Missing listing id.' }, { status: 400 });
  }

  const patch: AdminUpdatePayload = { id };

  if (body.status !== undefined) {
    if (!isValidProjectStatus(body.status)) {
      return NextResponse.json(
        { error: 'status must be pending, published, or rejected.' },
        { status: 400 }
      );
    }
    patch.status = body.status;
  }

  if (body.reject_reason !== undefined) {
    if (body.reject_reason !== null && typeof body.reject_reason !== 'string') {
      return NextResponse.json({ error: 'reject_reason must be a string or null.' }, { status: 400 });
    }
    patch.reject_reason =
      typeof body.reject_reason === 'string' ? body.reject_reason.trim().slice(0, 500) : null;
  }

  if (body.is_featured !== undefined) {
    if (typeof body.is_featured !== 'boolean') {
      return NextResponse.json({ error: 'is_featured must be a boolean.' }, { status: 400 });
    }
    patch.is_featured = body.is_featured;
  }

  if (body.plan_tier !== undefined) {
    if (!isValidPlanTier(body.plan_tier)) {
      return NextResponse.json(
        { error: 'plan_tier must be free, featured, or sponsored.' },
        { status: 400 }
      );
    }
    patch.plan_tier = body.plan_tier;
  }

  if (body.sort !== undefined) {
    const sortNum = Number(body.sort);
    if (!Number.isFinite(sortNum)) {
      return NextResponse.json({ error: 'sort must be a finite number.' }, { status: 400 });
    }
    patch.sort = Math.floor(sortNum);
  }

  const repo = await getDirectoryRepository();
  const updated = await repo.updateProjectAdmin(patch);
  if (!updated.ok) {
    return NextResponse.json({ error: updated.error }, { status: 404 });
  }

  return NextResponse.json({ ok: true, item: updated.project });
}
