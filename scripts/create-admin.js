#!/usr/bin/env node
// Generate a strong SESSION_SECRET for the Cloudflare Pages runtime.
import { randomBytes } from 'node:crypto';
const secret = randomBytes(32).toString('base64url');
console.log('Set this value as the Cloudflare Pages runtime secret SESSION_SECRET:\n');
console.log(secret);
console.log('\nDo not commit this value to Git.');
