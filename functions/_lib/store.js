// The ONLY file that talks to GitHub. To move the data to another host, rewrite this file.
// Config (secrets): DATA_REPO "owner/name", GITHUB_TOKEN (fine-grained, Contents read+write on that repo),
// DATA_BRANCH (plain var, default main).
import { HttpError } from './http.js';

const API = 'https://api.github.com';

function cfg(env) {
  if (!env.DATA_REPO || !env.GITHUB_TOKEN) throw new HttpError(500, 'DATA_REPO / GITHUB_TOKEN are not configured');
  return { repo: env.DATA_REPO, token: env.GITHUB_TOKEN, branch: env.DATA_BRANCH || 'main' };
}

function gh(env, path, { method = 'GET', body, accept = 'application/vnd.github+json' } = {}) {
  const c = cfg(env);
  const headers = {
    authorization: 'Bearer ' + c.token,
    accept,
    'x-github-api-version': '2022-11-28',
    'user-agent': 'noodlebin',
  };
  let payload;
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = typeof body === 'string' || body instanceof ArrayBuffer ? body : JSON.stringify(body);
  }
  return fetch(`${API}/repos/${c.repo}${path}`, { method, headers, body: payload });
}

async function fail(r) {
  let m = '';
  try { m = (await r.json()).message || ''; } catch { /* no body */ }
  if (r.status === 429 || (r.status === 403 && /rate limit|abuse|secondary/i.test(m))) {
    return new HttpError(429, 'GitHub rate limit hit. Wait a minute, then try again.', r.headers.get('retry-after'));
  }
  if (r.status === 401 || r.status === 403) return new HttpError(502, 'GitHub rejected the token (expired, or no access to the data repo).');
  if (r.status === 404) return new HttpError(502, 'Data repo or branch not found. Check DATA_REPO and DATA_BRANCH.');
  return new HttpError(502, `GitHub error ${r.status}${m ? ': ' + m : ''}`);
}

async function gj(env, path, opts) {
  const r = await gh(env, path, opts);
  if (!r.ok) throw await fail(r);
  return r.json();
}

// Raw file at the branch tip. Returns a Response (stream it) or null if the path does not exist.
export async function readRaw(env, path) {
  const c = cfg(env);
  const r = await gh(env, `/contents/${path}?ref=${encodeURIComponent(c.branch)}`, { accept: 'application/vnd.github.raw+json' });
  if (r.status === 404) return null;
  if (!r.ok) throw await fail(r);
  return r;
}

export async function readText(env, path) {
  const r = await readRaw(env, path);
  return r ? r.text() : null;
}

// Upload a binary file as a git blob. `body` is the exact JSON GitHub expects: {"content":"<base64>","encoding":"base64"}
export async function createBlob(env, body) {
  const j = await gj(env, '/git/blobs', { method: 'POST', body });
  return j.sha;
}

// Content hash of index.json. This is the optimistic-concurrency token between devices.
export async function revOf(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// One atomic commit: put = [{path, content}], blobs = [{path, sha}], del = [path].
// Deleting a path that does not exist is skipped (the git API would error).
export async function commit(env, { message, put = [], blobs = [], del = [] }) {
  const c = cfg(env);
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = await gj(env, `/git/ref/heads/${encodeURIComponent(c.branch)}`);
    const head = ref.object.sha;
    const base = (await gj(env, `/git/commits/${head}`)).tree.sha;
    const tree = [];
    for (const f of put) tree.push({ path: f.path, mode: '100644', type: 'blob', content: f.content });
    for (const b of blobs) tree.push({ path: b.path, mode: '100644', type: 'blob', sha: b.sha });
    if (del.length) {
      const t = await gj(env, `/git/trees/${base}?recursive=1`);
      const have = new Set(t.tree.map((e) => e.path));
      for (const p of new Set(del)) if (have.has(p)) tree.push({ path: p, mode: '100644', type: 'blob', sha: null });
    }
    if (!tree.length) return head;
    const nt = await gj(env, '/git/trees', { method: 'POST', body: { base_tree: base, tree } });
    const nc = await gj(env, '/git/commits', { method: 'POST', body: { message, tree: nt.sha, parents: [head] } });
    const r = await gh(env, `/git/refs/heads/${encodeURIComponent(c.branch)}`, { method: 'PATCH', body: { sha: nc.sha, force: false } });
    if (r.ok) return nc.sha;
    if (r.status === 422 && attempt < 2) continue; // branch moved under us; rebuild on the new head
    throw await fail(r);
  }
  throw new HttpError(409, 'The data repo changed while saving. Try again.');
}
