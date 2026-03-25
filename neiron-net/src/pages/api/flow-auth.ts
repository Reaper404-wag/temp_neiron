import type { APIRoute } from 'astro';
import { prisma } from '../../lib/prisma';

const AP_INTERNAL_URL = 'http://host.docker.internal:8070/api';
const AP_ADMIN_EMAIL = 'admin@neiron.net';
const AP_ADMIN_PASSWORD = 'NeiR0n_Admin_2026!';

let adminToken: string | null = null;

async function getAdminToken(): Promise<string> {
  if (adminToken) return adminToken;
  const resp = await fetch(`${AP_INTERNAL_URL}/v1/authentication/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: AP_ADMIN_EMAIL, password: AP_ADMIN_PASSWORD }),
  });
  if (!resp.ok) throw new Error('AP admin login failed');
  const data = await resp.json();
  adminToken = data.token;
  return adminToken!;
}

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const token = await getAdminToken();
    const userEmail = locals.user.email;
    const userName = locals.user.name || 'User';

    // Try to sign in existing AP user
    try {
      const signInResp = await fetch(`${AP_INTERNAL_URL}/v1/authentication/sign-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: userEmail,
          password: `neiron_ap_${locals.user.id}`,
        }),
      });
      if (signInResp.ok) {
        const userData = await signInResp.json();
        return new Response(JSON.stringify({
          token: userData.token,
          projectId: userData.projectId,
        }), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        });
      }
    } catch {}

    // User doesn't exist — create via admin API
    const createResp = await fetch(`${AP_INTERNAL_URL}/v1/authentication/sign-up`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: userEmail,
        password: `neiron_ap_${locals.user.id}`,
        firstName: userName.split(' ')[0] || 'User',
        lastName: userName.split(' ').slice(1).join(' ') || '',
        newsLetter: false,
        trackEvents: false,
      }),
    });

    if (!createResp.ok) {
      const err = await createResp.text();
      return new Response(JSON.stringify({ error: 'Не удалось создать аккаунт: ' + err }), {
        status: 500, headers: { 'Content-Type': 'application/json' },
      });
    }

    const newUser = await createResp.json();
    return new Response(JSON.stringify({
      token: newUser.token,
      projectId: newUser.projectId,
    }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
