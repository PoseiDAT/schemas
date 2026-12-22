import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { bannerFor, siteVariant } from './site-variant.ts';

const content = bannerFor(siteVariant(process.env));

export const onRequest = defineRouteMiddleware((context) => {
  if (content === null) return;
  context.locals.starlightRoute.entry.data.banner = { content };
});
