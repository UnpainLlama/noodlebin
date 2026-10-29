// Thin client for the Pages Functions API. A 401 anywhere sends you to the login page.
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(path, opts = {}) {
  let r;
  try {
    r = await fetch(path, { credentials: 'same-origin', ...opts });
  } catch {
    throw new ApiError(0, 'network error');
  }
  if (r.status === 401) {
    location.href = '/login';
    throw new ApiError(401, 'signed out');
  }
  if (!r.ok) {
    let m = '';
    try { m = (await r.json()).error; } catch { /* not json */ }
    throw new ApiError(r.status, m || 'HTTP ' + r.status);
  }
  return r;
}

const JSON_HDR = { 'content-type': 'application/json' };

export const api = {
  async index() {
    const r = await call('/api/index');
    return { rev: r.headers.get('x-rev'), data: await r.json() };
  },
  async note(id) {
    return (await call('/api/notes/' + id)).text();
  },
  async save(payload) {
    return (await call('/api/save', { method: 'POST', headers: JSON_HDR, body: JSON.stringify(payload) })).json();
  },
  // b64 = base64 of the file bytes. Body shape must match what GitHub's blob API expects.
  async blob(b64) {
    const body = '{"content":"' + b64 + '","encoding":"base64"}';
    return (await (await call('/api/blob', { method: 'POST', headers: JSON_HDR, body })).json()).sha;
  },
  async logout() {
    await call('/api/auth/logout', { method: 'POST' });
  },
};
