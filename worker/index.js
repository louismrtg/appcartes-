function base64UrlEncodeBytes(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeString(value) {
  return base64UrlEncodeBytes(new TextEncoder().encode(value));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) {
    return false;
  }
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(new Uint8Array(hashA), new Uint8Array(hashB));
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function requireAdmin(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) {
    return false;
  }
  const token = auth.slice(7).trim();
  return timingSafeEqualStr(token, env.PUSH_ADMIN_TOKEN || '');
}

async function buildVapidJwt(audience, subject, privateJwkStr) {
  const header = base64UrlEncodeString(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = base64UrlEncodeString(JSON.stringify({ aud: audience, exp, sub: subject }));
  const signingInput = `${header}.${payload}`;
  const jwk = JSON.parse(privateJwkStr);
  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(sigBuffer))}`;
}

async function sendEmptyVapidPush(endpoint, env) {
  const audience = new URL(endpoint).origin;
  const jwt = await buildVapidJwt(audience, 'mailto:dev@lmart.eu.org', env.VAPID_PRIVATE_JWK);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`,
      TTL: '86400',
      Urgency: 'high',
      'Content-Length': '0',
    },
  });
  await res.arrayBuffer().catch(() => {});
  return res.status;
}

async function listAllSubscriptionKeys(env) {
  const keys = [];
  let cursor;
  do {
    const page = await env.PUSH_SUBS.list({ prefix: 'sub:', cursor });
    for (const key of page.keys) {
      keys.push(key.name);
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return keys;
}

async function sendChristmasToAll(env) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_JWK) {
    throw new Error('Missing VAPID configuration');
  }

  const keyNames = await listAllSubscriptionKeys(env);
  let sent = 0;
  let failed = 0;
  let pruned = 0;
  const statuses = [];

  for (const keyName of keyNames) {
    const sub = await env.PUSH_SUBS.get(keyName, 'json');
    if (!sub || !sub.endpoint) {
      await env.PUSH_SUBS.delete(keyName);
      pruned++;
      continue;
    }

    try {
      const status = await sendEmptyVapidPush(sub.endpoint, env);
      statuses.push(status);
      if (status >= 200 && status < 300) {
        sent++;
      } else if (status === 404 || status === 410) {
        await env.PUSH_SUBS.delete(keyName);
        pruned++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }

  console.log(
    JSON.stringify({
      event: 'push_dispatch',
      total: keyNames.length,
      sent,
      failed,
      pruned,
    })
  );

  return { total: keyNames.length, sent, failed, pruned, statuses };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/push/vapid-public-key' && request.method === 'GET') {
      return jsonResponse({ publicKey: env.VAPID_PUBLIC_KEY || '' });
    }

    if (url.pathname === '/api/push/subscribe' && request.method === 'POST') {
      try {
        const body = await request.json();
        const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
        const p256dh = typeof body?.keys?.p256dh === 'string' ? body.keys.p256dh : '';
        const auth = typeof body?.keys?.auth === 'string' ? body.keys.auth : '';
        if (!endpoint.startsWith('https://') || !p256dh || !auth) {
          return jsonResponse({ ok: false, error: 'Invalid subscription' }, 400);
        }
        const keyName = `sub:${await sha256Hex(endpoint)}`;
        await env.PUSH_SUBS.put(
          keyName,
          JSON.stringify({
            endpoint,
            keys: { p256dh, auth },
            updatedAt: Date.now(),
          })
        );
        return jsonResponse({ ok: true });
      } catch {
        return jsonResponse({ ok: false, error: 'Bad request' }, 400);
      }
    }

    if (url.pathname === '/api/push/unsubscribe' && request.method === 'POST') {
      try {
        const body = await request.json();
        const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
        if (endpoint.startsWith('https://')) {
          const keyName = `sub:${await sha256Hex(endpoint)}`;
          await env.PUSH_SUBS.delete(keyName);
        }
        return jsonResponse({ ok: true });
      } catch {
        return jsonResponse({ ok: false }, 400);
      }
    }

    if (url.pathname === '/api/push/status' && request.method === 'GET') {
      if (!(await requireAdmin(request, env))) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const keys = await listAllSubscriptionKeys(env);
      return jsonResponse({ count: keys.length, cron: '0 8 25 12 *' });
    }

    if (url.pathname === '/api/push/test' && request.method === 'POST') {
      if (!(await requireAdmin(request, env))) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const result = await sendChristmasToAll(env);
      return jsonResponse(result);
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(sendChristmasToAll(env));
  },
};
