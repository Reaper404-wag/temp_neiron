import type { APIRoute } from 'astro';

/**
 * POST /api/ai/complete — Neiron AI endpoint for Activepieces workflows
 * Accepts a prompt, sends to Claude via gateway, returns response
 * Used as HTTP Request block in Activepieces workflows
 */
export const POST: APIRoute = async ({ request }) => {
  let body: { prompt?: string; model?: string; apiKey?: string; systemPrompt?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const prompt = body.prompt?.trim();
  const apiKey = body.apiKey?.trim() || request.headers.get('x-api-key')?.trim();
  const model = body.model || 'claude-haiku-4-5';
  const systemPrompt = body.systemPrompt || 'Ты — AI-ассистент. Отвечай кратко и по делу на русском языке.';

  if (!prompt) {
    return new Response(JSON.stringify({ error: 'Поле prompt обязательно' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Укажите apiKey в теле запроса или заголовке x-api-key' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // Forward to neiron backend
    const resp = await fetch('http://host.docker.internal:3101/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!resp.ok) {
      const err = await resp.text();
      return new Response(JSON.stringify({ error: `AI error: ${resp.status}`, details: err }), {
        status: resp.status, headers: { 'Content-Type': 'application/json' },
      });
    }

    const data = await resp.json();
    const reply = data.choices?.[0]?.message?.content || '';

    return new Response(JSON.stringify({
      reply,
      model: data.model,
      usage: data.usage,
    }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
