import type { APIRoute } from 'astro';

const APP_VERSION = '0.1.0';

export const GET: APIRoute = async () => {
  return new Response(JSON.stringify({
    version: APP_VERSION,
    downloads: {
      web: '/panel/',
      windows: null,
      macos: null,
      linux: null,
    },
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
