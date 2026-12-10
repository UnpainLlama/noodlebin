# noodlebin

A full-screen personal archive running on Cloudflare Pages. Authentication uses a single app password. All archive data is stored in Cloudflare R2; GitHub is used only to host this application's source code and trigger deployments.

## R2 storage layout

Bind a Cloudflare R2 bucket to the Pages project with the binding name `BUCKET`. The default bucket name in this repository is `noodlebin-data`.

- `index.json`: archive tree, titles, timestamps and metadata
- `notes/{id}.html`: note bodies
- `files/{id}.{ext}`: uploaded files
- `_staging/{random-id}`: temporary upload objects, moved into place on save

Each save uploads changed objects first, then publishes `index.json` using an R2 ETag conditional write. This prevents two devices from silently overwriting each other's archive index. Deleted objects are removed only after the new index is published.

## Cloudflare setup

1. Open **Workers & Pages → noodlebin → Settings → Bindings**.
2. Add an **R2 bucket binding**:
   - Variable name: `BUCKET`
   - R2 bucket: `noodlebin-data`
3. Create the bucket first under **R2 Object Storage → Create bucket** if it does not exist.
4. Under **Settings → Variables and secrets**, add runtime secrets:
   - `APP_PASSWORD`: the password used on the login page
   - `SESSION_SECRET`: a random secret of at least 32 characters
5. Keep the Pages production branch set to `main`. Save settings and trigger a new production deployment.

No `DATA_REPO`, `GITHUB_TOKEN`, or `DATA_BRANCH` setting is needed. The old GitHub data repository is no longer read or written by this app.

## Local development

Copy `.dev.vars.example` to `.dev.vars`, set both secrets, and configure the R2 bucket binding in `wrangler.toml` or use a local R2 bucket via Wrangler. Then run:

```sh
npm run dev
```

## Image downloads

Right-click or long-press an image inside a note and choose **Download image**. Embedded images download as image files, while images attached as file nodes use the existing download link. Private R2 image links are requested in attachment mode and remain protected by the signed-in session.

## Save behavior

Changes to notes, formatting, embedded images, checklists, titles, folders, bookmarks, tree order, trash operations, and completed file uploads automatically save after about 1.4 seconds without further edits. Press **Save now** or `Ctrl+S` to save immediately. Selecting items, searching, filtering, opening menus, expanding folders, copying, and downloading do not save by themselves. Switching notes commits the edited note to the pending save queue; signing out attempts to save pending changes and stays signed in if that save fails. A browser warning appears if you try to leave while changes are still pending.

Each save writes to the same R2 archive. Other devices see saved changes after reload. The app does not provide live collaborative editing; conflicting saves return HTTP 409 rather than silently overwriting data.

## Security

The password is checked server-side and never shipped to browser JavaScript. Successful sign-in creates a signed, HttpOnly, Secure, SameSite=Strict cookie. The Pages middleware protects app assets and all data APIs. Uploaded HTML/SVG and unknown file types are downloaded rather than rendered inline. R2 is private; access is only through the authenticated Pages Functions.

## Limits

- Notes are limited to 2 MB each.
- Individual uploads are limited to 25 MB.
- The R2 bucket must remain private; do not enable public bucket access.
- Configure an R2 lifecycle rule to remove stale `_staging/` objects after 1–2 days.
