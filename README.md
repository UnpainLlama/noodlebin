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
└─ auth/credentials.json               legacy passkey data (not used by password login)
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
| `APP_PASSWORD` | the password used on the login page |

`DATA_BRANCH` (default `main`) is a plain variable in `wrangler.toml`.

**6. Sign in.** Open `https://<project>.pages.dev/login` and enter the app password. There is no username, email, passkey, or setup-token step. The server issues a 14-day, signed, HttpOnly session cookie after validating the password.

**7. Smoke test.** Create, rename, move, delete, restore; press save; reload and confirm it persisted; search by text and by date; upload a small image and a PDF; download an `.html` upload (it must download, never render); sign out and back in.

## Moving the data repo
1. `git clone --mirror OLD` then `git push --mirror NEW` (history included).
2. New fine-grained token on the new repo.
3. Update the `DATA_REPO` and `GITHUB_TOKEN` secrets, redeploy.
4. `git clone NEW`, then `node scripts/verify-data.js ./NEW`.

## Moving the code repo
Pages connects only to GitHub or GitLab. I found no documented way to repoint an existing project, so create a new Pages project from the new repo, re-add the secrets, then move the domain.

## Backups
The data repo *is* the copy: every save is a commit. Keep an occasional `git clone` of it on your own machine (guards against losing the GitHub account). Purging only removes things from the current tree; older copies stay in git history.

## When something breaks
- **"saved from another device"**: another device saved first. Reload; unsaved edits in this tab are lost, so copy them out first.
- **"GitHub rate limit"**: wait a minute and press save again.
- **Lost access to the app**: set a new `APP_PASSWORD` secret in Cloudflare Pages and redeploy. Rotate `SESSION_SECRET` as well to invalidate existing sessions.
- **Token expired**: create a new token, update `GITHUB_TOKEN`, redeploy.

## Limits worth knowing
- Uploads up to 25 MB each (larger images are downscaled in the browser). Notes up to 2 MB each. Keep the data repo comfortably under GitHub's recommended size (about 10 GB, and ideally far less).
- Inline preview for images, PDF and audio only. No video: the GitHub API has no range requests, so seeking would not work.
- Search covers titles, file names and note text. The first search on a device downloads all notes once, then caches them in the browser.
- Free Workers plan: 10 ms CPU per request. Very large archives (many thousands of nodes) may need the $5 plan; the symptom is error 1102 on load or save.

## Local development
`cp .dev.vars.example .dev.vars` (or `node scripts/create-admin.js --write-dev-vars`), fill in `DATA_REPO`, `GITHUB_TOKEN`, and `APP_PASSWORD`, then run `npm run dev`. Use a long, unique local password.

## Security model
Password-only app access; the password is read from the `APP_PASSWORD` Cloudflare secret and checked on the server, never embedded in client JavaScript. Successful sign-in creates a signed, `HttpOnly; Secure; SameSite=Strict` host-only cookie. The middleware protects the app page, static app assets, and all data APIs; write requests also require a same-origin `Origin` header. CSP disallows inline scripts. Uploads are served only through the session-checked API and only the image/PDF/audio allowlist renders inline, everything else is forced to download. Anyone holding `GITHUB_TOKEN` or write access to the data repo can change your data, so keep both private.
