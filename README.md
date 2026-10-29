# noodlebin

Personal archive. Cloudflare Pages serves the UI and a small API; **all data lives in a private GitHub repo** (the "data repo"). No database, no object storage.

```
noodlebin/            this repo (code, deployed by Cloudflare)
├─ public/            index.html login.html app.css js/{app,api,upload,viewers,login}.js
├─ functions/         _middleware.js  _lib/{store,auth,files,http}.js  api/...
└─ scripts/           create-admin.js  import-legacy.js  verify-data.js

noodlebin-data/       private repo (your data, written by the app)
├─ archive.json  index.json            tree, titles, dates, bookmarks, trash flags
├─ notes/{id}.html   files/{id}.{ext}  bodies and uploads
└─ auth/credentials.json               passkey public keys
```

Saving is explicit: edits stay in the browser until **[save]** / Ctrl+S, which makes one commit.

## Deploy

**1. Data repo.** Create an empty *private* GitHub repo `noodlebin-data`, then build its first commit locally:
```
node scripts/import-legacy.js legacy.json ./noodlebin-data     # or "-" instead of legacy.json for an empty archive
cd noodlebin-data && git init -b main && git add -A && git commit -m "initial data"
git remote add origin git@github.com:YOU/noodlebin-data.git && git push -u origin main
```
To export the old single-file app's notes first: open the old page, run `copy(localStorage.getItem('ut.archive.v1'))` in the browser console, paste into `legacy.json`. Keep that file until you have checked the import.

**2. Token.** GitHub > Settings > Developer settings > Fine-grained tokens: repository access = *only* `noodlebin-data`, permission **Contents: Read and write**. Pick an expiry and note the date; when it lapses, saving fails with "GitHub rejected the token" until you replace the `GITHUB_TOKEN` secret.

**3. Code repo.** `npm install` once locally and commit `package-lock.json`, then push this folder to a GitHub repo (no secrets are in it).

**4. Cloudflare Pages.** Workers & Pages > Create > Pages > connect Git > pick the code repo.
Build command `npm ci`, output directory `public`, root directory empty. Under Settings > Builds, turn off preview deployments (previews would not have your secrets).

**5. Secrets** (Settings > Variables and Secrets, type *Secret*; redeploy afterwards):

| name | value |
|---|---|
| `DATA_REPO` | `YOU/noodlebin-data` |
| `GITHUB_TOKEN` | the token from step 2 |
| `SESSION_SECRET` | from `npm run secrets` |
| `SETUP_TOKEN` | from `npm run secrets` |

`DATA_BRANCH` (default `main`) is a plain variable in `wrangler.toml`.

**6. First passkey.** Open `https://<project>.pages.dev/login#setup`, paste `SETUP_TOKEN`, enroll. The token stops working once one passkey exists. Add a second device from **View > Add passkey on this device**. Passkeys are tied to the hostname: when you move to a custom domain, enroll again there.

**7. Smoke test.** Create, rename, move, delete, restore; press save; reload and confirm it persisted; search by text and by date; upload a small image and a PDF; download an `.html` upload (it must download, never render); sign out and back in.

## Moving the data repo
1. `git clone --mirror OLD` then `git push --mirror NEW` (history included).
2. New fine-grained token on the new repo.
3. Update the `DATA_REPO` and `GITHUB_TOKEN` secrets, redeploy.
4. `git clone NEW`, then `node scripts/verify-data.js ./NEW`. Passkeys need no change.

Only `functions/_lib/store.js` knows about GitHub; another host means rewriting that one file.

## Moving the code repo
Pages connects only to GitHub or GitLab. I found no documented way to repoint an existing project, so create a new Pages project from the new repo, re-add the four secrets, then move the domain. A new project gets a new `*.pages.dev` name, which means re-enrolling passkeys unless you already use a custom domain.

## Backups
The data repo *is* the copy: every save is a commit. Keep an occasional `git clone` of it on your own machine (guards against losing the GitHub account). Purging only removes things from the current tree; older copies stay in git history.

## When something breaks
- **"saved from another device"**: another device saved first. Reload; unsaved edits in this tab are lost, so copy them out first.
- **"GitHub rate limit"**: wait a minute and press save again.
- **Lost every passkey**: in the data repo set `auth/credentials.json` to `[]`, then use `/login#setup` with `SETUP_TOKEN`.
- **Token expired**: new token, update `GITHUB_TOKEN`, redeploy.

## Limits worth knowing
- Uploads up to 25 MB each (larger images are downscaled in the browser). Notes up to 2 MB each. Keep the data repo comfortably under GitHub's recommended size (about 10 GB, and ideally far less).
- Inline preview for images, PDF and audio only. No video: the GitHub API has no range requests, so seeking would not work.
- Search covers titles, file names and note text. The first search on a device downloads all notes once, then caches them in the browser.
- Free Workers plan: 10 ms CPU per request. Very large archives (many thousands of nodes) may need the $5 plan; the symptom is error 1102 on load or save.

## Local development
`cp .dev.vars.example .dev.vars` (or `node scripts/create-admin.js --write-dev-vars`), fill it in, `npm run dev`. Passkeys work on `localhost`.

## Security model
Passkey-only; session is an HMAC-signed `HttpOnly; Secure; SameSite=Strict` cookie with no Domain attribute; `Origin` is checked on every write; CSP is `script-src 'self'` (no inline script); uploads are served only through the session-checked API and only the image/PDF/audio allowlist renders inline, everything else is forced to download. Anyone holding `GITHUB_TOKEN` or write access to the data repo can change your data, so keep both private.
