# Architecture and API Contracts

Agent 0 freezes the initial contract. Changes after freeze need a written decision, updated tests and notice to affected agents.

## Components
| Component | Location | Responsibility |
|---|---|---|
| Android | android/ | Native Prism Gallery |
| Browser app | public/ | Existing Noodlebin web |
| Pages Functions | functions/ | Authenticated API |
| D1 | Cloudflare binding | Metadata/hierarchy/order |
| R2 | Private BUCKET binding | Notes, files, thumbs, staging |
| Schema | migrations/ | D1 SQL |
| Importer | scripts/ | Legacy index.json to D1 |
| Tests | tests/ | Unit/integration/regression |

Do not store note HTML or file bytes in D1.

## D1 schema
The planned nodes table preserves legacy fields id,p,k,t,s,c,u,i,d,m,z,f,x plus pos for sibling ordering. Required index: (p,pos). Agent 0 owns migrations/0001_init.sql. Inspect current index.json/backend to establish exact type, nullability and meaning of every field; do not guess abbreviations. Preserve IDs, parent links, order and values. Import must not change R2.

## Node model and operations
~~~kotlin
data class CloudNode(
 val id: String, val parent: String?, val kind: String, val title: String,
 val starred: Boolean, val created: String?, val modified: String?,
 val trashed: String?, val mime: String?, val size: Long,
 val fileName: String?, val ext: String?
)
~~~

| Operation | Fields | Purpose |
|---|---|---|
| addNote | id,parent,title | Create note |
| addFolder | id,parent,title | Create folder |
| addFile | id,parent,name,mime,size,ext,created | Create file |
| rename | id,title | Rename |
| move | id,parent,before | Move/order; before may be null |
| bookmark | id,on | Toggle bookmark |
| trash | id | Move to trash |
| restore | id | Restore |
| purge | id | Permanently delete node and linked objects |

Clients generate stable IDs. Validate IDs/parents/types/references. POST /api/ops accepts up to 20 operations and applies them atomically; repeats must be safe. Moves cannot create cycles.

## Authentication
POST /api/auth/device accepts {password}; success returns {token,expires}; lifetime 90 days. Native APIs use Authorization: Bearer. Valid bearer requests do not require Origin. Use secure random tokens/verifier storage; never log credentials.

POST /api/auth/session exchanges valid bearer token for normal secure browser cookie. Preserve Secure, HttpOnly, SameSite and suitable path/domain. Browser cookie writes retain Origin/CSRF. Agent 0 and Agent 1 agree exact expires encoding.

## Node and notes routes
| Route | Contract |
|---|---|
| GET /api/nodes | Authenticated; {v:1,nodes:[...]} from D1 in sibling order |
| POST /api/ops | {ops:[...]}; <=20 atomic repeat-safe operations |
| GET /api/notes/{id} | Authenticated note HTML from R2; x-rev revision/ETag |
| PUT /api/notes/{id} | {html,rev}; {rev} on success; 409 if stale; max 2 MB |

Notes remain at notes/{id}.html. Check node access before R2. Revision compare/write prevents lost updates. A 409 must preserve both browser versions.

## Multipart and media routes
| Route | Contract |
|---|---|
| POST /api/upload | {name,size,mime} → {id,ext,uploadId,partSize}; partSize 10 MiB |
| PUT /api/upload/{id}.{ext}?uploadId=...&part=n | Upload part → {etag} |
| POST /api/upload/{id}.{ext}?uploadId=... | {parts:[...]} completes files/{id}.{ext} |
| DELETE /api/upload/{id}.{ext}?uploadId=... | Abort multipart |
| PUT /api/thumbs/{id} | JPEG <=200 KB → thumbs/{id}.jpg |
| GET /api/thumbs/{id} | Authenticated thumbnail |
| GET /api/files/{id}.{ext} | Authenticated file; Range; MP4/WebM inline |

Never overwrite existing objects. Validate metadata, content where practical, IDs, part numbers and upload ownership. Support files larger than old 25 MB cap; target test includes >100 MB and range seeking subject to current Cloudflare limits. Range reads use 206 and Content-Range; invalid ranges handled safely. Only approved media renders inline. R2 remains private.

## Errors
Errors are JSON {error} with appropriate HTTP status. Do not expose stacks, tokens or internal bucket details. Purge removes linked note/file/thumb safely and is retryable across D1/R2.

## Android interfaces (Agent 0 owns)
~~~kotlin
interface CloudSession {
 val signedIn: StateFlow<Boolean>
 suspend fun signIn(url: String, password: String): Result<Unit>
 fun signOut()
 fun open(method: String, path: String): HttpURLConnection
}
interface CloudRepository {
 val nodes: StateFlow<List<CloudNode>>
 suspend fun refresh(): Result<Unit>
 suspend fun apply(ops: List<JSONObject>): Result<Unit>
}
interface UploadQueue {
 val state: StateFlow<List<Transfer>>
 fun enqueue(uris: List<Uri>, parentId: String?)
 fun retry(id: String)
 fun cancel(id: String)
}
interface CloudFiles {
 suspend fun thumbnail(node: CloudNode): Uri?
 suspend fun localCopy(node: CloudNode): Uri?
 suspend fun keepOffline(node: CloudNode, on: Boolean)
 suspend fun saveToDevice(node: CloudNode)
 fun clearCache()
}
~~~

Screens: CloudScreen(onBack), CloudSettings(onBack), CloudNotesScreen(noteId,onBack), CloudViewer(nodes,startIndex,onClose), UploadSettings(). Agent 0 creates compiling stubs. Define Transfer once with stable ID, progress, state, retry and safe failure data.

## Web embeds and constraints
- /?embed=notes&id={id}: one note without tree/menu/app chrome.
- /?embed=notes: note list without full chrome.
- Web: vanilla HTML/CSS/JS; no framework/CDN.
- Android networking: HttpURLConnection and org.json.
- Only pre-approved new Android library: WorkManager 2.9.x.
- Agent 0 alone edits Gradle, AndroidManifest, wrangler.toml and initial migration during foundation.
- Preserve notices and R2 paths.