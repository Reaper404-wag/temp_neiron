import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const userId = locals.user.id;

  // Check gateway exists
  const gateways = await prisma.$queryRaw<any[]>`
    SELECT id FROM user_gateways WHERE user_id = ${userId}
  `;
  if (!gateways.length) {
    return new Response(JSON.stringify({ error: 'Шлюз не найден' }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
    });
  }

  const fs = await import('node:fs');
  const path = await import('node:path');
  const { execSync } = await import('node:child_process');

  const gatewayDir = `/home/prakir/neiron-data/gateways/${userId}/.openclaw`;

  if (!fs.existsSync(gatewayDir)) {
    return new Response(JSON.stringify({ error: 'Данные шлюза не найдены' }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const tmpFile = `/tmp/neiron-backup-${userId}-${Date.now()}.tar.gz`;

    execSync(`tar -czf ${tmpFile} -C /home/prakir/neiron-data/gateways/${userId} .openclaw`, {
      timeout: 30000,
    });

    const fileBuffer = fs.readFileSync(tmpFile);
    fs.unlinkSync(tmpFile);

    const date = new Date().toISOString().split('T')[0];
    const filename = `neiron-backup-${date}.tar.gz`;

    return new Response(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/gzip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(fileBuffer.length),
      },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: 'Ошибка создания бэкапа: ' + err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
