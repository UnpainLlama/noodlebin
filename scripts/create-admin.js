#!/usr/bin/env node
// Generate a signing secret for noodlebin sessions.
//   node scripts/create-admin.js                 print a SESSION_SECRET + install command
//   node scripts/create-admin.js --write-dev-vars  also create .dev.vars for local development
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const secret = randomBytes(32).toString('base64url');
const project = 'noodlebin';

console.log(`
SESSION_SECRET=${secret}

Install it as a Pages secret (Dashboard > Workers & Pages > ${project} > Settings > Variables and Secrets,
type "Secret"), or with the CLI:

  npx wrangler pages secret put SESSION_SECRET --project-name ${project}

Also configure APP_PASSWORD as a separate Pages secret. Use a long, unique password.
You still need DATA_REPO (owner/name) and GITHUB_TOKEN (fine-grained token, Contents read+write on that one repo).

Clear this terminal after copying the secret.
`);

if (process.argv.includes('--write-dev-vars')) {
  if (existsSync('.dev.vars') && !process.argv.includes('--force')) {
    console.log('.dev.vars already exists; not touched (use --force to overwrite).');
  } else {
    writeFileSync('.dev.vars', `DATA_REPO=owner/noodlebin-data\nDATA_BRANCH=main\nGITHUB_TOKEN=github_pat_REPLACE_ME\nSESSION_SECRET=${secret}\nAPP_PASSWORD=choose-a-long-unique-password\n`);
    console.log('Wrote .dev.vars. Edit DATA_REPO, GITHUB_TOKEN, and APP_PASSWORD.');
  }
}
