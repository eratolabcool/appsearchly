import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import { resolveStorageMode } from '../src/lib/config';
import { buildSitemapXml, buildSoftwareApplicationJsonLd } from '../src/lib/seo';
import { createD1Repository, type D1DatabaseLike, type D1PreparedStatementLike } from '../src/lib/storage/d1';
import {
  buildMediaPublicUrl,
  createR2MediaStorage,
  generateMediaKey,
  MAX_UPLOAD_BYTES,
  resolveServedContentType,
  validateMediaSegments,
  validateUploadedImage,
  type R2BucketLike,
  type R2ObjectLike,
} from '../src/lib/storage/r2';
import { isPostgresUniqueError } from '../src/lib/storage/supabase';
import { validateSafeImageUrl, validateSubmission } from '../src/lib/validation';

// Minimal valid magic-byte buffers for PNG, JPEG, and WebP
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01,
]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const SVG_BYTES = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

function toSqlParams(values: unknown[]) {
  return values.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v as null | number | string | Uint8Array;
  });
}

function createSqliteD1Adapter(sqlite: DatabaseSync): D1DatabaseLike {
  return {
    prepare(query: string): D1PreparedStatementLike {
      let boundValues: unknown[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          boundValues = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
          const prepared = sqlite.prepare(query);
          const row = prepared.get(...toSqlParams(boundValues)) as Record<string, unknown> | undefined;
          if (!row) return null;
          if (colName !== undefined) return (row[colName] ?? null) as T | null;
          return row as T;
        },
        async all<T = Record<string, unknown>>(): Promise<{ results?: T[] }> {
          const prepared = sqlite.prepare(query);
          const rows = prepared.all(...toSqlParams(boundValues)) as T[];
          return { results: rows };
        },
        async run<T = Record<string, unknown>>() {
          const prepared = sqlite.prepare(query);
          const info = prepared.run(...toSqlParams(boundValues));
          return {
            success: true,
            meta: {
              changes: Number(info.changes ?? 0),
              last_row_id: Number(info.lastInsertRowid ?? 0),
            },
            results: [] as T[],
          };
        },
      };
      return stmt;
    },
  };
}

function createInMemoryR2Bucket(): R2BucketLike {
  const store = new Map<string, { bytes: Uint8Array; contentType?: string; cacheControl?: string }>();
  return {
    async put(key, value, options) {
      const bytes =
        value instanceof Uint8Array
          ? new Uint8Array(value)
          : value instanceof ArrayBuffer
            ? new Uint8Array(value.slice(0))
            : new Uint8Array();
      store.set(key, {
        bytes,
        contentType: options?.httpMetadata?.contentType,
        cacheControl: options?.httpMetadata?.cacheControl,
      });
    },
    async get(key): Promise<R2ObjectLike | null> {
      const entry = store.get(key);
      if (!entry) return null;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(entry.bytes);
          controller.close();
        },
      });
      return {
        body,
        size: entry.bytes.byteLength,
        etag: `"${entry.bytes.byteLength}"`,
        httpMetadata: {
          contentType: entry.contentType,
          cacheControl: entry.cacheControl,
        },
      };
    },
  };
}

describe('Cloudflare storage mode fail-closed guards', () => {
  it('supports d1, supabase, and local-seed and fails closed in production', () => {
    assert.throws(
      () => resolveStorageMode({ NODE_ENV: 'production' } as NodeJS.ProcessEnv),
      /Fail-closed configuration error/
    );

    assert.throws(
      () =>
        resolveStorageMode(
          { NODE_ENV: 'production', DIRECTORY_STORAGE_MODE: 'd1' } as NodeJS.ProcessEnv,
          { hasD1Binding: false }
        ),
      /binding "DB" is missing/
    );

    assert.equal(
      resolveStorageMode(
        { NODE_ENV: 'production', DIRECTORY_STORAGE_MODE: 'd1' } as NodeJS.ProcessEnv,
        { hasD1Binding: true }
      ),
      'd1'
    );

    assert.equal(
      resolveStorageMode({ NODE_ENV: 'production' } as NodeJS.ProcessEnv, { hasD1Binding: true }),
      'd1'
    );

    assert.throws(
      () =>
        resolveStorageMode({
          NODE_ENV: 'development',
          DIRECTORY_STORAGE_MODE: 'unknown-mode',
        } as NodeJS.ProcessEnv),
      /Unsupported DIRECTORY_STORAGE_MODE/
    );
  });

  it('detects Postgres 23505 unique constraint errors for 409 mapping', () => {
    assert.equal(isPostgresUniqueError({ code: '23505' }), true);
    assert.equal(isPostgresUniqueError({ code: '42P01' }), false);
    assert.equal(isPostgresUniqueError(null), false);
    assert.equal(isPostgresUniqueError(new Error('boom')), false);
  });
});

describe('D1 schema & seed integrity', () => {
  it('loads d1-schema.sql and clean d1-categories-seed.sql (12 categories, 0 projects, idempotent)', () => {
    const schemaSql = readFileSync(path.resolve(process.cwd(), 'data', 'd1-schema.sql'), 'utf8');
    const seedSql = readFileSync(
      path.resolve(process.cwd(), 'data', 'd1-categories-seed.sql'),
      'utf8'
    );

    const db = new DatabaseSync(':memory:');
    try {
      db.exec(schemaSql);
      db.exec(seedSql);
      db.exec(seedSql); // Idempotent re-run

      const catCount = (db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number }).cnt;
      const projCount = (db.prepare('SELECT COUNT(*) AS cnt FROM projects').get() as { cnt: number }).cnt;
      const slugs = (
        db.prepare('SELECT slug FROM categories ORDER BY sort DESC').all() as Array<{ slug: string }>
      ).map((r) => r.slug);
      assert.equal(catCount, 12);
      assert.equal(projCount, 0);
      assert.deepEqual(slugs.slice(0, 4), ['mcp-servers', 'agent-skills', 'games', 'game-tools']);
    } finally {
      db.close();
    }
  });

  it('generates optional --include-legacy-apps seed with 94 projects, decoded HTML entities, and 27 toolify.ai reports', () => {
    const tmpDir = mkdtempSync(path.join(tmpdir(), 'appsearchly-d1-seed-'));
    const outPath = path.join(tmpDir, 'legacy.sql');
    const schemaSql = readFileSync(path.resolve(process.cwd(), 'data', 'd1-schema.sql'), 'utf8');

    try {
      const stdout = execFileSync(
        process.execPath,
        [path.resolve(process.cwd(), 'scripts', 'generate-d1-seed.mjs'), '--include-legacy-apps', '--out', outPath],
        { encoding: 'utf8' }
      );

      assert.ok(stdout.includes('Flagged 27 legacy websiteUrl entries pointing to toolify.ai'));
      assert.ok(stdout.includes('Do NOT apply legacy seed to production D1'));

      const legacySql = readFileSync(outPath, 'utf8');
      assert.ok(!legacySql.includes('&#x27;'), 'Expected HTML entity &#x27; to be decoded');

      const db = new DatabaseSync(':memory:');
      try {
        db.exec(schemaSql);
        db.exec(legacySql);

        const catCount = (db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number }).cnt;
        const projCount = (db.prepare('SELECT COUNT(*) AS cnt FROM projects').get() as { cnt: number }).cnt;
        const entityRows = (
          db.prepare("SELECT COUNT(*) AS cnt FROM projects WHERE description LIKE '%&#x27;%'").get() as {
            cnt: number;
          }
        ).cnt;
        assert.equal(catCount, 12);
        assert.equal(projCount, 94);
        assert.equal(entityRows, 0);
      } finally {
        db.close();
      }
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('D1 repository CRUD, empty states, and UNIQUE -> duplicate mapping', () => {
  it('handles clean empty start, submit -> approve lifecycle, R2 media keys, and UNIQUE conflicts', async () => {
    const schemaSql = readFileSync(path.resolve(process.cwd(), 'data', 'd1-schema.sql'), 'utf8');
    const seedSql = readFileSync(
      path.resolve(process.cwd(), 'data', 'd1-categories-seed.sql'),
      'utf8'
    );

    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec(schemaSql);
    sqlite.exec(seedSql);

    try {
      const repo = createD1Repository(createSqliteD1Adapter(sqlite));
      assert.equal(repo.mode, 'd1');

      // Empty state checks (12 categories, 0 projects)
      const initialStats = await repo.getStats();
      assert.equal(initialStats.categoryCount, 12);
      assert.equal(initialStats.publishedCount, 0);
      assert.equal(initialStats.featuredCount, 0);

      const emptyList = await repo.listPublishedProjects();
      assert.equal(emptyList.total, 0);
      assert.equal(emptyList.items.length, 0);

      const emptyTrending = await repo.getTrendingProjects();
      assert.equal(emptyTrending.length, 0);

      const emptySearch = await repo.searchPublishedProjects({ query: 'anything' });
      assert.equal(emptySearch.total, 0);

      const categories = await repo.listCategories();
      assert.equal(categories.length, 12);
      assert.ok(categories.every((c) => c.project_count === 0));
      assert.equal(categories[0].slug, 'mcp-servers');
      assert.equal(categories[1].slug, 'agent-skills');

      const emptySitemap = buildSitemapXml(
        categories.map((c) => ({ slug: c.slug })),
        await repo.listAllPublishedForSitemap()
      );
      assert.ok(emptySitemap.includes('https://appsearchly.com/category/productivity'));
      assert.ok(!emptySitemap.includes('/tools/'));

      // Submit a new listing with R2 logo_key
      const logoKey = generateMediaKey('png', new Date('2026-12-29T00:00:00Z'));
      const submission = {
        name: 'EchoCraft D1',
        url: 'https://echocraft.example.com',
        title: 'AI audio polishing toolkit for creators',
        description: 'Clean up voice recordings, remove room noise, and master podcasts in seconds.',
        category: 'Music & Audio',
        tags: ['Audio', 'Podcast'],
        submitted_email: 'maker@echocraft.example.com',
        avatar_url: `/api/media/${logoKey}`,
        img_url: null,
        logo_key: logoKey,
        screenshot_key: null,
        plan_tier: 'free' as const,
      };

      const created = await repo.createPendingSubmission(submission, 'echocraft-d1');
      assert.equal(created.ok, true);
      if (!created.ok) return;
      assert.equal(created.project.status, 'pending');
      assert.equal(created.project.logo_key, logoKey);

      // Not publicly visible while pending
      assert.equal(await repo.getPublishedProjectBySlug('echocraft-d1'), null);

      // Duplicate slug & URL rejected cleanly
      const dupSlug = await repo.createPendingSubmission(submission, 'echocraft-d1');
      assert.equal(dupSlug.ok, false);
      if (!dupSlug.ok) assert.equal(dupSlug.reason, 'duplicate_slug');

      const dupUrl = await repo.createPendingSubmission(
        {
          ...submission,
          name: 'EchoCraft Clone',
          url: 'https://www.echocraft.example.com/?utm_source=qa',
        },
        'echocraft-clone'
      );
      assert.equal(dupUrl.ok, false);
      if (!dupUrl.ok) assert.equal(dupUrl.reason, 'duplicate_url');

      // Direct SQLite UNIQUE race error maps to duplicate_slug (409)
      const racingDb: D1DatabaseLike = {
        prepare(sql: string) {
          const base = createSqliteD1Adapter(sqlite).prepare(sql);
          const stmt: D1PreparedStatementLike = {
            bind(...values: unknown[]) {
              base.bind(...values);
              return stmt;
            },
            first: (col) => base.first(col),
            all: () => base.all(),
            async run() {
              if (/^\s*INSERT\s+INTO\s+projects/i.test(sql)) {
                throw new Error('D1_ERROR: UNIQUE constraint failed: projects.slug');
              }
              return base.run();
            },
          };
          return stmt;
        },
      };
      const racingRepo = createD1Repository(racingDb);
      const raceRes = await racingRepo.createPendingSubmission(
        {
          ...submission,
          name: 'Race Winner',
          url: 'https://race.example.com',
        },
        'race-winner'
      );
      assert.equal(raceRes.ok, false);
      if (!raceRes.ok) assert.equal(raceRes.reason, 'duplicate_slug');

      // Approve listing -> visible publicly and in sitemap
      const approved = await repo.updateProjectAdmin({
        id: created.project.id,
        status: 'published',
        is_featured: true,
        sort: 50,
      });
      assert.equal(approved.ok, true);

      const live = await repo.getPublishedProjectBySlug('echocraft-d1');
      assert.ok(live);
      assert.equal(live.is_featured, true);
      assert.equal(live.logo_key, logoKey);

      const searchHit = await repo.searchPublishedProjects({ query: 'podcast' });
      assert.equal(searchHit.total, 1);
      assert.equal(searchHit.items[0].slug, 'echocraft-d1');

      const ld = buildSoftwareApplicationJsonLd(live);
      assert.equal(ld.image, `https://appsearchly.com/api/media/${logoKey}`);

      // Reject removes from public visibility
      const rejected = await repo.updateProjectAdmin({
        id: created.project.id,
        status: 'rejected',
        reject_reason: 'Test cleanup',
      });
      assert.equal(rejected.ok, true);
      assert.equal(await repo.getPublishedProjectBySlug('echocraft-d1'), null);
    } finally {
      sqlite.close();
    }
  });
});

describe('R2 media validation, traversal protection, and storage', () => {
  it('accepts valid PNG, JPEG, and WebP magic bytes and rejects SVG, spoofing, empty, and >2MB', () => {
    assert.equal(validateUploadedImage('image/png', PNG_BYTES).ok, true);
    assert.equal(validateUploadedImage('image/jpeg', JPEG_BYTES).ok, true);
    assert.equal(validateUploadedImage('image/webp', WEBP_BYTES).ok, true);

    const svgReject = validateUploadedImage('image/svg+xml', SVG_BYTES);
    assert.equal(svgReject.ok, false);
    if (!svgReject.ok) assert.equal(svgReject.status, 415);

    const spoofPng = validateUploadedImage('image/png', SVG_BYTES);
    assert.equal(spoofPng.ok, false);
    if (!spoofPng.ok) assert.equal(spoofPng.status, 415);

    const mismatch = validateUploadedImage('image/jpeg', PNG_BYTES);
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) assert.equal(mismatch.status, 415);

    const empty = validateUploadedImage('image/png', new Uint8Array());
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.status, 400);

    const oversized = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    oversized.set(PNG_BYTES, 0);
    const tooBig = validateUploadedImage('image/png', oversized);
    assert.equal(tooBig.ok, false);
    if (!tooBig.ok) assert.equal(tooBig.status, 413);
  });

  it('stores and retrieves images with strict key format and rejects traversal segments', async () => {
    const bucket = createInMemoryR2Bucket();
    const storage = createR2MediaStorage(bucket);
    const putRes = await storage.putImage('image/png', PNG_BYTES, new Date('2026-12-29T00:00:00Z'));
    assert.equal(putRes.ok, true);
    if (!putRes.ok) return;

    assert.match(
      putRes.key,
      /^submissions\/2026-12\/[0-9a-f-]{36}\.png$/
    );
    assert.equal(putRes.url, `/api/media/${putRes.key}`);
    assert.equal(
      buildMediaPublicUrl(putRes.key, 'https://media.appsearchly.com/'),
      `https://media.appsearchly.com/${putRes.key}`
    );

    const fetched = await storage.getImage(putRes.key);
    assert.equal(fetched.ok, true);
    if (fetched.ok) {
      assert.equal(fetched.contentType, 'image/png');
    }

    const missing = await storage.getImage('submissions/2026-12/00000000-0000-0000-0000-000000000000.png');
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.status, 404);

    // Traversal and unsafe segments must all be rejected
    const badSegments = [
      ['..', 'etc', 'passwd.png'],
      ['submissions', '%2e%2e', '2026-12', '00000000-0000-0000-0000-000000000000.png'],
      ['submissions', '2026-12', '00000000-0000-0000-0000-000000000000.svg'],
      ['submissions\\2026-12\\00000000-0000-0000-0000-000000000000.png'],
      ['submissions', '2026-12%2f00000000-0000-0000-0000-000000000000.png'],
      ['submissions', '2026-12', 'not-a-uuid.png'],
      [],
    ];
    for (const segs of badSegments) {
      assert.equal(validateMediaSegments(segs), null, `Expected rejection for ${JSON.stringify(segs)}`);
    }

    // Never serve image/svg+xml even if R2 metadata is tampered
    assert.equal(
      resolveServedContentType(putRes.key, 'image/svg+xml'),
      'image/png'
    );
  });

  it('validates /api/media URLs and media keys in validateSubmission', () => {
    const validKey = generateMediaKey('webp', new Date('2026-12-29T00:00:00Z'));
    assert.equal(validateSafeImageUrl(`/api/media/${validKey}`).ok, true);
    assert.equal(validateSafeImageUrl('https://cdn.example.com/logo.png').ok, true);
    assert.equal(validateSafeImageUrl('/api/media/../secret.png').ok, false);
    assert.equal(validateSafeImageUrl('/api/media/submissions/2026-12/bad.svg').ok, false);
    assert.equal(validateSafeImageUrl('javascript:alert(1)').ok, false);

    const badKeySubmit = validateSubmission(
      {
        name: 'Media Check',
        url: 'https://mediacheck.example.com',
        title: 'Testing invalid media keys',
        description: 'Ensures invalid logo_key or screenshot_key values are rejected.',
        category: 'Productivity',
        submitted_email: 'qa@example.com',
        logo_key: '../etc/passwd',
      },
      ['Productivity']
    );
    assert.equal(badKeySubmit.ok, false);
    if (!badKeySubmit.ok && badKeySubmit.fieldErrors) {
      assert.ok(badKeySubmit.fieldErrors.avatar_url);
    }
  });
});

describe('AdminQueue URL safety guard', () => {
  it('guards item.url via validateSafeHttpUrl before rendering href', () => {
    const src = readFileSync(
      path.resolve(process.cwd(), 'src', 'components', 'AdminQueue.tsx'),
      'utf8'
    );
    assert.ok(src.includes('validateSafeHttpUrl'));
    assert.ok(!src.includes('href={item.url}'));
    assert.ok(src.includes('href={safeUrl.url}'));
  });
});
