import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';

// POST /api/gateway/agents — create a new agent
export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: { name?: string; description?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Некорректный запрос' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const name = body.name?.trim();
  if (!name || name.length < 2 || name.length > 30) {
    return new Response(JSON.stringify({ error: 'Имя агента: 2-30 символов' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  // Sanitize agent ID
  const agentId = name.toLowerCase().replace(/[^a-zа-яё0-9_-]/g, '-').replace(/-+/g, '-');

  const userId = locals.user.id;
  const fs = await import('node:fs');
  const path = await import('node:path');

  const gatewayDir = `/home/prakir/neiron-data/gateways/${userId}/.openclaw`;
  const agentDir = path.join(gatewayDir, 'agents', agentId);
  const workspaceDir = path.join(gatewayDir, `workspace-${agentId}`);

  if (fs.existsSync(agentDir)) {
    return new Response(JSON.stringify({ error: 'Агент с таким именем уже существует' }), {
      status: 409, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // Create agent directories
    fs.mkdirSync(path.join(agentDir, 'sessions'), { recursive: true });
    fs.mkdirSync(workspaceDir, { recursive: true });

    // Create agent SOUL.md
    const description = body.description || `AI-ассистент ${name}`;
    fs.writeFileSync(path.join(workspaceDir, 'SOUL.md'), `# ${name}\n\n${description}\n\n## Правила\n- Всегда отвечай на русском языке\n- Будь полезным и конкретным\n`);
    fs.writeFileSync(path.join(workspaceDir, 'IDENTITY.md'), `# ${name}\n\n- **Имя:** ${name}\n- **Язык:** Русский\n`);

    // Fix permissions
    const { execSync } = await import('node:child_process');
    execSync(`chown -R prakir:prakir ${agentDir} ${workspaceDir}`, { timeout: 5000 });

    return new Response(JSON.stringify({ ok: true, agentId, name }), {
      status: 201, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
