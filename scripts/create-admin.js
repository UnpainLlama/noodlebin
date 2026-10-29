#!/usr/bin/env node
// Generates SESSION_SECRET and SETUP_TOKEN and prints how to install them. Nothing is sent anywhere.
//   node scripts/create-admin.js                 print values + commands
//   node scripts/create-admin.js --write-dev-vars  also create .dev.vars for local `npm run dev`
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const secret = randomBytes(32).toString('base64url');
const token = randomBytes(18).toString('base64url');
const project = 'noodlebin';

console.log(`
SESSION_SECRET=${secret}
SETUP_TOKEN=${token}

Install them as Pages secrets (Dashboard > Workers & Pages > ${project} > Settings > Variables and Secrets,
type "Secret"), or with the CLI, one at a time:

  npx wrangler pages secret put SESSION_SECRET --project-name ${project}
  npx wrangler pages secret put SETUP_TOKEN    --project-name ${project}

You also need DATA_REPO (owner/name) and GITHUB_TOKEN (fine-grained token, Contents read+write on that one repo).

Then open https://<your-site>/login#setup, paste SETUP_TOKEN, and enroll this device.
The token stops working as soon as one passkey exists. Enroll a second device from View > Add passkey.
Clear this terminal afterwards.
`);

if (process.argv.includes('--write-dev-vars')) {
  if (existsSync('.dev.vars') && !process.argv.includes('--force')) {
    console.log('.dev.vars already exists; not touched (use --force to overwrite).');
  } else {
    writeFileSync('.dev.vars', `DATA_REPO=owner/noodlebin-data\nDATA_BRANCH=main\nGITHUB_TOKEN=github_pat_REPLACE_ME\nSESSION_SECRET=${secret}\nSETUP_TOKEN=${token}\n`);
    console.log('Wrote .dev.vars. Edit DATA_REPO and GITHUB_TOKEN.');
  }
}
