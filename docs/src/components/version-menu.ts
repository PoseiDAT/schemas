export interface MenuEntry {
  label: string;
  path: string;
  current: boolean;
}

interface Line {
  line: string;
  version: string;
  path: string;
}

/** A path on this site: `/` or one folder below the root. Anything else, such as `//host/`, leaves the site. */
const SITE_PATH = /^\/(?:[A-Za-z0-9._-]+\/)?$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isSitePath = (value: unknown): value is string => typeof value === 'string' && SITE_PATH.test(value);

const withTrailingSlash = (path: string): string => (path.endsWith('/') ? path : `${path}/`);

function isLine(value: unknown): value is Line {
  return (
    isObject(value) &&
    typeof value.line === 'string' &&
    typeof value.version === 'string' &&
    isSitePath(value.path)
  );
}

/** Entries in order: latest line, older lines highest first, next. Bad input gives []. */
export function menuEntries(versions: unknown, base: string): MenuEntry[] {
  if (!isObject(versions)) return [];
  const { latest, lines, next } = versions;
  if (latest !== null && typeof latest !== 'string') return [];
  if (!Array.isArray(lines) || !lines.every(isLine)) return [];
  const nextPath = isObject(next) ? next.path : undefined;
  if (next !== undefined && !isSitePath(nextPath)) return [];

  const latestLine = lines.find((line) => line.line === latest);
  if (latest !== null && latestLine === undefined) return [];

  const current = withTrailingSlash(base);
  const entries: MenuEntry[] = [];
  if (latestLine !== undefined) {
    entries.push({
      label: `${latestLine.version} (latest)`,
      path: '/',
      current: current === '/' || current === latestLine.path,
    });
  }
  for (const line of lines) {
    if (line === latestLine) continue;
    entries.push({ label: line.version, path: line.path, current: current === line.path });
  }
  if (isSitePath(nextPath)) {
    entries.push({ label: 'next (unreleased)', path: nextPath, current: current === nextPath });
  }
  return entries;
}

/** The same page under another base: targetUrl('/next/reference/core/journal/', '/next/', '/0.1/') -> '/0.1/reference/core/journal/'. */
export function targetUrl(pathname: string, fromBase: string, toBase: string): string {
  const from = withTrailingSlash(fromBase);
  if (!pathname.startsWith(from)) return toBase;
  // Without the leading slashes of the rest, '/' + '/x/' cannot become the address '//x/' of another host.
  return toBase + pathname.slice(from.length).replace(/^\/+/, '');
}
