import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';

// GET /api/gateway/memory?q=query — search agent memory files
export const GET: APIRoute = async ({ url, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const query = url.searchParams.get('q')?.trim();
  if (!query || query.length < 2) {
    return new Response(JSON.stringify({ error: 'Запрос минимум 2 символа' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const userId = locals.user.id;
  const fs = await import('node:fs');
  const path = await import('node:path');

  const workspaceDir = `/home/prakir/neiron-data/gateways/${userId}/.openclaw/workspace`;

  if (!fs.existsSync(workspaceDir)) {
    return new Response(JSON.stringify({ results: [] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const results: Array<{ file: string; line: number; text: string }> = [];
    const lowerQuery = query.toLowerCase();

    function searchDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory() && entry.name !== '.git' && entry.name !== 'node_modules') {
          searchDir(fullPath);
        } else if (entry.isFile() && /\.(md|txt|json|ts|js)$/.test(entry.name)) {
          try {
            const content = fs.readFileSync(fullPath, 'utf8');
            const lines = content.split('\n');
            lines.forEach((line: string, i: number) => {
              if (line.toLowerCase().includes(lowerQuery)) {
                results.push({
                  file: path.relative(workspaceDir, fullPath),
                  line: i + 1,
                  text: line.trim().substring(0, 200),
                });
              }
            });
          } catch {}
        }
      }
    }

    searchDir(workspaceDir);

    // Also search memory directory
    const memoryDir = path.join(workspaceDir, '..', 'agents', 'main', 'sessions');
    if (fs.existsSync(memoryDir)) {
      searchDir(memoryDir);
    }

    return new Response(JSON.stringify({ results: results.slice(0, 50), total: results.length }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
