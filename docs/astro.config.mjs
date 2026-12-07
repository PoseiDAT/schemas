import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

const isNext = process.env.DOCS_VARIANT === 'next';

export default defineConfig({
  site: 'https://poseidat.org',
  base: isNext ? '/next/' : '/',
  integrations: [
    starlight({
      title: 'PoseiDAT',
      disable404Route: true,
      description:
        'An open data format to exchange scientific, technical and economic activity data of fishing vessels.',
      logo: { src: './src/assets/logo.svg', replacesTitle: true },
      favicon: '/favicon.svg',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/PoseiDAT/schemas' },
      ],
      editLink: { baseUrl: 'https://github.com/PoseiDAT/schemas/edit/master/docs/' },
      customCss: ['./src/styles/custom.css'],
      head: isNext ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }] : [],
      routeMiddleware: isNext ? './src/next-banner.ts' : undefined,
      plugins: isNext ? [] : [starlightLinksValidator()],
      sidebar: [
        { label: 'Tutorials', items: [{ autogenerate: { directory: 'tutorials' } }] },
        { label: 'How-to guides', items: [{ autogenerate: { directory: 'how-to' } }] },
        { label: 'Explanation', items: [{ autogenerate: { directory: 'explanation' } }] },
        {
          label: 'Reference',
          items: [
            { label: 'Overview', slug: 'reference' },
            { label: 'Entries', items: [{ autogenerate: { directory: 'reference/entry' } }] },
            { label: 'Core', collapsed: true, items: [{ autogenerate: { directory: 'reference/core' } }] },
            { label: 'Enums', collapsed: true, items: [{ autogenerate: { directory: 'reference/enum' } }] },
          ],
        },
      ],
    }),
  ],
});
