// Password-only sign-in. The password is checked by the server and never embedded in this file.
const form = document.querySelector('#login-form');
const input = document.querySelector('#password');
const button = document.querySelector('#login-button');
const message = document.querySelector('#lm');

function say(text, error = false) {
  message.textContent = text;
  message.className = error ? 'err' : '';
}

async function start() {
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (response.ok) location.replace('/');
  } catch {
    // Keep the login form available when the status request fails.
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!input.value) {
    input.focus();
    return;
  }

  button.disabled = true;
  say('Signing in...');
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: input.value }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      say(result.error || 'Sign-in failed.', true);
      input.select();
      input.focus();
      return;
    }
    say('Signed in.');
    location.replace('/');
  } catch {
    say('Network error. Try again.', true);
  } finally {
    button.disabled = false;
  }
});

start();
