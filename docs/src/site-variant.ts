export type SiteVariant =
  | { kind: 'root'; base: '/' }
  | { kind: 'next'; base: '/next/' }
  | { kind: 'line'; base: string; version: string };

const LATEST_URL = 'https://poseidat.org/';

export function siteVariant(env: Record<string, string | undefined>): SiteVariant {
  const base = env.DOCS_BASE;
  if (base === undefined || base === '' || base === '/') return { kind: 'root', base: '/' };
  if (base === '/next/') return { kind: 'next', base: '/next/' };

  const line = /^\/(\d+\.\d+)\/$/.exec(base)?.[1];
  if (line === undefined) {
    throw new Error(`DOCS_BASE must be "/", "/next/" or a line like "/0.2/", but it is "${base}".`);
  }

  const version = env.DOCS_VERSION;
  if (version === undefined || !/^\d+\.\d+\.\d+$/.test(version) || !version.startsWith(`${line}.`)) {
    throw new Error(
      `DOCS_VERSION must be a version of the line ${line} like "${line}.0", but it is ${
        version === undefined ? 'not set' : `"${version}"`
      } for DOCS_BASE "${base}".`,
    );
  }
  return { kind: 'line', base, version };
}

export function bannerFor(variant: SiteVariant): string | null {
  switch (variant.kind) {
    case 'root':
      return null;
    case 'next':
      return `This page describes unreleased changes. <a href="${LATEST_URL}">Go to the released documentation.</a>`;
    case 'line':
      return `This page describes version ${variant.version}. <a href="${LATEST_URL}">Go to the latest released documentation.</a>`;
  }
}
