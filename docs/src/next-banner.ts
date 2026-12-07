import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

export const onRequest = defineRouteMiddleware((context) => {
  context.locals.starlightRoute.entry.data.banner = {
    content:
      'This page describes unreleased changes. <a href="https://poseidat.org/">Go to the released documentation.</a>',
  };
});
