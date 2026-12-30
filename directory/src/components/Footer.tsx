import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-blue-500 text-xs font-bold text-white">
                A
              </span>
              <span className="text-base font-bold text-slate-900">AppSearchly</span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-500">
              Curated directory of AI apps, developer tools, creative software, and interactive
              experiences at <span className="font-medium text-slate-700">appsearchly.com</span>.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Directory
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/" className="hover:text-indigo-600 transition-colors">
                  Discover All
                </Link>
              </li>
              <li>
                <Link href="/category/mcp-servers" className="hover:text-indigo-600 transition-colors">
                  MCP Servers
                </Link>
              </li>
              <li>
                <Link href="/category/agent-skills" className="hover:text-indigo-600 transition-colors">
                  Agent Skills
                </Link>
              </li>
              <li>
                <Link href="/categories" className="hover:text-indigo-600 transition-colors">
                  Categories
                </Link>
              </li>
              <li>
                <Link href="/trending" className="hover:text-indigo-600 transition-colors">
                  Trending Tools
                </Link>
              </li>
              <li>
                <Link href="/search" className="hover:text-indigo-600 transition-colors">
                  Search
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Platform
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/submit" className="hover:text-indigo-600 transition-colors">
                  Submit a Tool
                </Link>
              </li>
              <li>
                <Link href="/radar" className="hover:text-indigo-600 transition-colors">
                  Game Radar
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-indigo-600 transition-colors">
                  Admin Review Queue
                </Link>
              </li>
              <li>
                <Link href="/sitemap.xml" className="hover:text-indigo-600 transition-colors">
                  Sitemap
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-100 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} AppSearchly. All rights reserved.</p>
          <p>
            Directory UX &amp; schema inspired by{' '}
            <a
              href="https://github.com/chatmcp/mcpso"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-600"
            >
              chatmcp/mcpso
            </a>{' '}
            (Apache-2.0).
          </p>
        </div>
      </div>
    </footer>
  );
}
