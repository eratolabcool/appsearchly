import { createHash, timingSafeEqual } from 'node:crypto';

export type AdminAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string };

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function extractAdminToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  const directHeader = request.headers.get('x-admin-token');
  if (directHeader && directHeader.trim().length > 0) {
    return directHeader.trim();
  }
  return null;
}

export function verifyAdminToken(
  provided: string | null | undefined,
  configured: string | undefined = process.env.ADMIN_TOKEN
): AdminAuthResult {
  const expected = configured?.trim();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Admin access is disabled because ADMIN_TOKEN is not configured on this server.',
    };
  }

  const candidate = provided?.trim();
  if (!candidate) {
    return {
      ok: false,
      status: 401,
      error: 'Missing admin token.',
    };
  }

  const expectedDigest = sha256(expected);
  const candidateDigest = sha256(candidate);
  if (!timingSafeEqual(expectedDigest, candidateDigest)) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid admin token.',
    };
  }

  return { ok: true };
}
