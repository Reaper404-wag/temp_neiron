import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: { text?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const text = body.text?.trim();
  if (!text || text.length < 5 || text.length > 500) {
    return new Response(JSON.stringify({ error: 'Text must be 5-500 chars' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const authToken = process.env.ANTHROPIC_AUTH_TOKEN || '';
  if (!authToken) {
    return new Response(JSON.stringify({ error: 'Translation not configured' }), {
      status: 503, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'oauth-2025-04-20',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 300,
        messages: [{
          role: 'user',
          content: `Translate this UI text to Russian. Return ONLY the translation, nothing else. Keep technical terms (API, CLI, JSON, etc.) as-is. Text: "${text}"`
        }],
      }),
    });

    if (!resp.ok) {
      return new Response(JSON.stringify({ error: 'Translation API error' }), {
        status: 502, headers: { 'Content-Type': 'application/json' },
      });
    }

    const data = await resp.json();
    const translation = data.content?.[0]?.text?.trim()?.replace(/^["']|["']$/g, '') || '';

    return new Response(JSON.stringify({ translation }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
