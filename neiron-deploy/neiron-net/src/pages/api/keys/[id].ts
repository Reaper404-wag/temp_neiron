import type { APIRoute } from 'astro';
import { auth } from '../../../lib/auth';
import { logger } from '../../../lib/logger';

/**
 * DELETE /api/keys/:id — revoke an API key
 */
export const DELETE: APIRoute = async ({ params, request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const keyId = params.id;
  if (!keyId) {
    return new Response(JSON.stringify({ error: 'ID ключа обязателен' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    await auth.api.deleteApiKey({
      headers: request.headers,
      body: { keyId },
    });

    logger.info('API key deleted', { userId: locals.user.id, keyId });

    return new Response(JSON.stringify({ success: true }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    logger.error('API key deletion failed', { error: String(err) });
    return new Response(JSON.stringify({ error: 'Не удалось удалить ключ' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
