import { buildSitemapXml } from '@/lib/seo';
import { getDirectoryRepository } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function GET() {
  const repo = await getDirectoryRepository();
  const [categories, tools] = await Promise.all([
    repo.listCategories(),
    repo.listAllPublishedForSitemap(),
  ]);

  const xml = buildSitemapXml(
    categories.map((c) => ({ slug: c.slug })),
    tools
  );

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
}
