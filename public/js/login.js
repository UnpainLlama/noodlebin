// Passkey (WebAuthn) in the browser, written by hand so the only dependency stays server-side.
const $ = (s) => document.querySelector(s);
const b64u = {
  enc(buf) {
    let s = '';
    for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
    return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  },
  dec(str) {
    const s = str.replaceAll('-', '+').replaceAll('_', '/');
    return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0)).buffer;
  },
};

function say(t, err) { const m = $('#lm'); m.textContent = t; m.className = err ? 'err' : ''; }

async function post(path, body) {
  const r = await fetch(path, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
  });
  let d = {};
  try { d = await r.json(); } catch { /* empty */ }
  if (!r.ok) { const e = new Error(d.error || 'HTTP ' + r.status); e.data = d; e.status = r.status; throw e; }
  return d;
}

async function signIn() {
  const o = await post('/api/auth/login-options');
  const cred = await navigator.credentials.get({
    publicKey: {
      ...o,
      challenge: b64u.dec(o.challenge),
      allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: b64u.dec(c.id) })),
    },
  });
  const r = cred.response;
  await post('/api/auth/login', {
    response: {
      id: cred.id, rawId: b64u.enc(cred.rawId), type: cred.type,
      response: {
        clientDataJSON: b64u.enc(r.clientDataJSON),
        authenticatorData: b64u.enc(r.authenticatorData),
        signature: b64u.enc(r.signature),
        userHandle: r.userHandle ? b64u.enc(r.userHandle) : undefined,
      },
      clientExtensionResults: cred.getClientExtensionResults(),
      authenticatorAttachment: cred.authenticatorAttachment,
    },
  });
  location.href = '/';
}

async function enroll(token, label) {
  const o = await post('/api/auth/register-options', { token });
  const cred = await navigator.credentials.create({
    publicKey: {
      ...o,
      challenge: b64u.dec(o.challenge),
      user: { ...o.user, id: b64u.dec(o.user.id) },
      excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: b64u.dec(c.id) })),
    },
  });
  const r = cred.response;
  await post('/api/auth/register', {
    token, label,
    response: {
      id: cred.id, rawId: b64u.enc(cred.rawId), type: cred.type,
      response: {
        clientDataJSON: b64u.enc(r.clientDataJSON),
        attestationObject: b64u.enc(r.attestationObject),
        transports: r.getTransports ? r.getTransports() : [],
      },
      clientExtensionResults: cred.getClientExtensionResults(),
      authenticatorAttachment: cred.authenticatorAttachment,
    },
  });
}

const wrap = (fn) => async () => {
  try { say('waiting for your device...'); await fn(); }
  catch (e) {
    if (e.data && e.data.setup) { show('setup'); return say(''); }
    say(e.name === 'NotAllowedError' ? 'Cancelled.' : e.message, true);
  }
};

function show(which) {
  $('#v-in').hidden = which !== 'in';
  $('#v-setup').hidden = which !== 'setup';
}

async function start() {
  const signedIn = (await fetch('/api/auth/me', { credentials: 'same-origin' })).ok;
  if (location.hash === '#add') {
    if (!signedIn) { location.href = '/login'; return; }
    $('#setup-p').textContent = 'Signed in. Add a passkey on this device.';
    $('#tok').hidden = true;
    $('#b-setup').textContent = '[ add this device ]';
    $('#b-setup').onclick = wrap(async () => { await enroll('', $('#lbl').value.trim()); say('Passkey added.'); setTimeout(() => { location.href = '/'; }, 800); });
    return show('setup');
  }
  if (signedIn) { location.href = '/'; return; }
  $('#b-in').onclick = wrap(signIn);
  $('#b-setup').onclick = wrap(async () => { await enroll($('#tok').value.trim(), $('#lbl').value.trim()); location.href = '/'; });
  show(location.hash === '#setup' ? 'setup' : 'in');
}
start();
