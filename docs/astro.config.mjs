import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { siteVariant } from './src/site-variant.ts';

const variant = siteVariant(process.env);

export default defineConfig({
  site: 'https://poseidat.org',
  base: variant.base,
  integrations: [
    starlight({
      title: 'PoseiDAT',
      disable404Route: true,
      description:
        'An open data-interchange format for the scientific, technical, and economic activity data of fishing vessels.',
      // The dark logo has the letters "Posei" in white. The rest is the same.
      logo: { light: './src/assets/logo.svg', dark: './src/assets/logo-dark.svg', replacesTitle: true },
      favicon: '/favicon.svg',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/PoseiDAT/schemas' },
      ],
      editLink: {
        baseUrl: `https://github.com/PoseiDAT/schemas/edit/${variant.kind === 'next' ? 'next' : 'master'}/docs/`,
      },
      customCss: ['./src/styles/custom.css', './src/styles/schema-tree.css'],
      components: {
        ThemeSelect: './src/components/ThemeSelect.astro',
        Sidebar: './src/components/Sidebar.astro',
      },
      head: [
        // The script for the tree of properties on the reference pages. The tree works without it.
        { tag: 'script', attrs: { src: `${variant.base}property-tree.js`, defer: true } },
        ...(variant.kind !== 'root' ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }] : []),
      ],
      routeMiddleware: variant.kind !== 'root' ? './src/banner.ts' : undefined,
      plugins: variant.kind === 'root' ? [starlightLinksValidator()] : [],
      sidebar: [
        { label: 'Tutorials', items: [{ autogenerate: { directory: 'tutorials' } }] },
        { label: 'How-to guides', items: [{ autogenerate: { directory: 'how-to' } }] },
        { label: 'Explanation', items: [{ autogenerate: { directory: 'explanation' } }] },
        {
          label: 'Reference',
          items: [
            { label: 'Overview', slug: 'reference' },
            {
              label: 'Journal API',
              items: [
                { label: 'Overview', slug: 'journal-api' },
                { label: 'Requirements', slug: 'journal-api/requirements' },
                { label: 'Recommended capabilities', slug: 'journal-api/recommended-capabilities' },
                { label: 'Recommended HTTP interface', slug: 'journal-api/http-interface' },
                { label: 'Conformance samples', slug: 'journal-api/conformance-samples' },
              ],
            },
            { label: 'Entries', items: [{ autogenerate: { directory: 'reference/entry' } }] },
            { label: 'Core', collapsed: true, items: [{ autogenerate: { directory: 'reference/core' } }] },
            { label: 'Enums', collapsed: true, items: [{ autogenerate: { directory: 'reference/enum' } }] },
            { label: 'Glossary', slug: 'glossary' },
          ],
        },
      ],
    }),
  ],
});
