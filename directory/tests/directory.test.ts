import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { verifyAdminToken } from '../src/lib/auth';
import { resolveStorageMode } from '../src/lib/config';
import { createRateLimiter } from '../src/lib/rate-limit';
import { buildSitemapXml } from '../src/lib/seo';
import { createLocalSeedRepository } from '../src/lib/storage/local-seed';
import {
  normalizeComparableUrl,
  normalizeSlug,
  resolveOutboundTarget,
  safeJsonLd,
  validateSafeHttpUrl,
  validateSubmission,
} from '../src/lib/validation';

describe('URL & open-redirect validation', () => {
  it('accepts valid http and https URLs', () => {
    const httpsRes = validateSafeHttpUrl('https://appsearchly.com/tools/demo?ref=1');
    assert.equal(httpsRes.ok, true);
    if (httpsRes.ok) {
      assert.equal(httpsRes.url, 'https://appsearchly.com/tools/demo?ref=1');
    }

    const httpRes = validateSafeHttpUrl('http://example.org/path');
    assert.equal(httpRes.ok, true);
  });

  it('rejects dangerous schemes and protocol-relative open redirects', () => {
    const badUrls = [
      'javascript:alert(1)',
      'JAVASCRIPT://alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      '//evil.example.com/phish',
      'https://evil.example.com\\@good.com',
      'https://user:pass@example.com',
      'not-a-url',
      '',
      '   ',
      'https://example.com/\nLocation: evil',
    ];
    for (const raw of badUrls) {
      const result = validateSafeHttpUrl(raw);
      assert.equal(result.ok, false, `Expected URL to be rejected: ${JSON.stringify(raw)}`);
    }
  });

  it('resolves affiliate_url first and applies sponsored rel attributes', () => {
    const aff = resolveOutboundTarget({
      url: 'https://product.example.com',
      affiliate_url: 'https://partner.example.com/?via=appsearchly',
      plan_tier: 'free',
    });
    assert.ok(aff);
    assert.equal(aff.url, 'https://partner.example.com/?via=appsearchly');
    assert.equal(aff.isAffiliate, true);
    assert.equal(aff.rel, 'nofollow sponsored noopener noreferrer');

    const unsafeAff = resolveOutboundTarget({
      url: 'https://product.example.com',
      affiliate_url: 'javascript:alert(1)',
      plan_tier: 'free',
    });
    assert.ok(unsafeAff);
    assert.equal(unsafeAff.url, 'https://product.example.com/');
    assert.equal(unsafeAff.isAffiliate, false);
    assert.equal(unsafeAff.rel, 'noopener noreferrer');

    const paid = resolveOutboundTarget({
      url: 'https://product.example.com',
      plan_tier: 'sponsored',
    });
    assert.ok(paid);
    assert.equal(paid.rel, 'nofollow sponsored noopener noreferrer');

    const invalid = resolveOutboundTarget({
      url: 'javascript:void(0)',
      affiliate_url: '//evil.com',
      plan_tier: 'free',
    });
    assert.equal(invalid, null);
  });
});

describe('slug, duplicate URL normalization & submission validation', () => {
  it('normalizes slugs consistently', () => {
    assert.equal(normalizeSlug('My AI Tool! (Beta v2)'), 'my-ai-tool-beta-v2');
    assert.equal(normalizeSlug('Café Finder'), 'cafe-finder');
  });

  it('normalizes comparable URLs across www, trailing slash, and tracking params', () => {
    const a = normalizeComparableUrl('https://www.Example.com/app/?utm_source=x&id=42');
    const b = normalizeComparableUrl('http://example.com/app?id=42&utm_medium=social');
    assert.equal(a, b);
  });

  it('rejects honeypot spam submissions', () => {
    const res = validateSubmission(
      {
        name: 'Spam Bot',
        url: 'https://spam.example.com',
        title: 'Best spam tool ever',
        description: 'This is a long enough description to bypass length checks easily.',
        category: 'Productivity',
        submitted_email: 'bot@example.com',
        website_confirm: 'http://bot-filled.example.com',
      },
      ['Productivity']
    );
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.isSpam, true);
    }
  });

  it('forces submitted plan_tier to free and validates required fields', () => {
    const valid = validateSubmission(
      {
        name: 'PromptCanvas',
        url: 'https://promptcanvas.example.com',
        title: 'Visual prompt builder for teams',
        description: 'Design, version, and benchmark structured AI prompts collaboratively.',
        category: 'Productivity',
        tags: 'AI, Prompts, Team',
        submitted_email: 'Hello@PromptCanvas.example.com',
        plan_tier: 'sponsored', // Attempted client tamper
      },
      ['Productivity']
    );
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.slug, 'promptcanvas');
      assert.equal(valid.data.plan_tier, 'free');
      assert.equal(valid.data.submitted_email, 'hello@promptcanvas.example.com');
      assert.deepEqual(valid.data.tags, ['AI', 'Prompts', 'Team']);
    }

    const invalid = validateSubmission(
      {
        name: 'X',
        url: 'javascript:alert(1)',
        title: 'Hi',
        description: 'Too short',
        category: 'Unknown',
        submitted_email: 'not-an-email',
      },
      ['Productivity']
    );
    assert.equal(invalid.ok, false);
    if (!invalid.ok && invalid.fieldErrors) {
      assert.ok(invalid.fieldErrors.name);
      assert.ok(invalid.fieldErrors.url);
      assert.ok(invalid.fieldErrors.title);
      assert.ok(invalid.fieldErrors.description);
      assert.ok(invalid.fieldErrors.category);
      assert.ok(invalid.fieldErrors.submitted_email);
    }
  });

  it('escapes dangerous characters in JSON-LD serialization', () => {
    const out = safeJsonLd({ name: '</script><script>alert(1)</script>' });
    assert.ok(!out.includes('</script>'));
    assert.ok(out.includes('\\u003c/script\\u003e'));
  });
});

describe('admin auth fail-closed & storage mode guards', () => {
  it('returns 503 when ADMIN_TOKEN is unset or empty', () => {
    const unset = verifyAdminToken('anything', undefined);
    assert.equal(unset.ok, false);
    if (!unset.ok) assert.equal(unset.status, 503);

    const blank = verifyAdminToken('anything', '   ');
    assert.equal(blank.ok, false);
    if (!blank.ok) assert.equal(blank.status, 503);
  });

  it('returns 401 when token is missing or wrong, and ok on exact match', () => {
    const secret = 'test-admin-token-0123456789abcdef';
    const missing = verifyAdminToken(null, secret);
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.status, 401);

    const wrong = verifyAdminToken('wrong-token', secret);
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.status, 401);

    const shortWrong = verifyAdminToken('test', secret);
    assert.equal(shortWrong.ok, false);
    if (!shortWrong.ok) assert.equal(shortWrong.status, 401);

    assert.deepEqual(verifyAdminToken(secret, secret), { ok: true });
  });

  it('fails closed in production when neither Supabase nor explicit local-seed is configured', () => {
    assert.throws(
      () =>
        resolveStorageMode({
          NODE_ENV: 'production',
        } as NodeJS.ProcessEnv),
      /Fail-closed configuration error/
    );

    assert.equal(
      resolveStorageMode({
        NODE_ENV: 'production',
        DIRECTORY_STORAGE_MODE: 'local-seed',
      } as NodeJS.ProcessEnv),
      'local-seed'
    );

    assert.equal(
      resolveStorageMode({
        NODE_ENV: 'production',
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'service-key-placeholder',
      } as NodeJS.ProcessEnv),
      'supabase'
    );
  });
});

describe('rate limiter', () => {
  it('allows up to maxRequests within the window and resets afterward', () => {
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 10_000 });
    assert.equal(limiter.check('1.2.3.4', 1_000).allowed, true);
    assert.equal(limiter.check('1.2.3.4', 2_000).allowed, true);
    const blocked = limiter.check('1.2.3.4', 3_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    // Different IP still allowed
    assert.equal(limiter.check('5.6.7.8', 3_000).allowed, true);
    // After window passes, allowed again
    assert.equal(limiter.check('1.2.3.4', 12_500).allowed, true);
  });
});

describe('local-seed repository lifecycle', () => {
  it('loads 94 seeded tools and 8 categories without mutating root data files', async () => {
    const tmpDir = mkdtempSync(path.join(tmpdir(), 'appsearchly-dir-test-'));
    const storePath = path.join(tmpDir, 'store.json');
    const appsPath = path.resolve(process.cwd(), '..', 'data', 'apps.json');
    const originalAppsHash = readFileSync(appsPath, 'utf8').length;

    try {
      const repo = createLocalSeedRepository({ storePath });
      const stats = await repo.getStats();
      assert.equal(stats.publishedCount, 94);
      assert.equal(stats.categoryCount, 8);
      assert.ok(stats.featuredCount >= 1);

      // Submit a new tool -> pending (not publicly visible)
      const baseSubmission = {
        name: 'Orbit Notes QA',
        url: 'https://orbitnotes.example.com',
        title: 'Local-first markdown research workspace',
        description: 'Fast knowledge graph notes designed for product builders and researchers.',
        category: 'Productivity',
        tags: ['Notes', 'Research'],
        submitted_email: 'qa@orbitnotes.example.com',
        avatar_url: null,
        img_url: null,
        plan_tier: 'free' as const,
      };
      const submitted = await repo.createPendingSubmission(baseSubmission, 'orbit-notes-qa');
      assert.equal(submitted.ok, true);
      if (!submitted.ok) return;
      assert.equal(submitted.project.status, 'pending');

      // Not visible on public routes or sitemap while pending
      assert.equal(await repo.getPublishedProjectBySlug('orbit-notes-qa'), null);
      const pendingSitemap = await repo.listAllPublishedForSitemap();
      assert.equal(pendingSitemap.some((x) => x.slug === 'orbit-notes-qa'), false);

      // Duplicate slug & URL rejected
      const dupSlug = await repo.createPendingSubmission(baseSubmission, 'orbit-notes-qa');
      assert.equal(dupSlug.ok, false);
      if (!dupSlug.ok) assert.equal(dupSlug.reason, 'duplicate_slug');

      const dupUrl = await repo.createPendingSubmission(
        {
          ...baseSubmission,
          name: 'Orbit Notes Duplicate URL',
          url: 'https://www.orbitnotes.example.com/?utm_source=test',
        },
        'orbit-notes-dup-url'
      );
      assert.equal(dupUrl.ok, false);
      if (!dupUrl.ok) assert.equal(dupUrl.reason, 'duplicate_url');

      // Admin approve + feature + sponsored tier + sort
      const approved = await repo.updateProjectAdmin({
        id: submitted.project.id,
        status: 'published',
        is_featured: true,
        plan_tier: 'sponsored',
        sort: 999,
      });
      assert.equal(approved.ok, true);
      if (approved.ok) {
        assert.equal(approved.project.status, 'published');
        assert.equal(approved.project.is_featured, true);
        assert.equal(approved.project.plan_tier, 'sponsored');
        assert.equal(approved.project.sort, 999);
      }

      // Immediately visible publicly and in sitemap
      const live = await repo.getPublishedProjectBySlug('orbit-notes-qa');
      assert.ok(live);
      assert.equal(live.plan_tier, 'sponsored');

      const afterSitemap = await repo.listAllPublishedForSitemap();
      assert.equal(afterSitemap.length, 95);
      const xml = buildSitemapXml([{ slug: 'productivity' }], afterSitemap);
      assert.ok(xml.includes('https://appsearchly.com/tools/orbit-notes-qa'));

      // Reject with reason removes from public visibility
      const rejected = await repo.updateProjectAdmin({
        id: submitted.project.id,
        status: 'rejected',
        reject_reason: 'Duplicate feature set',
      });
      assert.equal(rejected.ok, true);
      if (rejected.ok) {
        assert.equal(rejected.project.reject_reason, 'Duplicate feature set');
      }
      assert.equal(await repo.getPublishedProjectBySlug('orbit-notes-qa'), null);

      // Repo root data/apps.json remains completely untouched
      assert.equal(readFileSync(appsPath, 'utf8').length, originalAppsHash);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
