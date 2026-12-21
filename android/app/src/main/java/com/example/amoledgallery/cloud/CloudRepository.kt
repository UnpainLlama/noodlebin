package com.example.amoledgallery.cloud

/**
 * Boundary for Noodlebin API v1.
 *
 * Implement requests according to docs/api/contract-v1.md. The wire contract is shared with the
 * browser client: the /api/auth routes, /api/index, /api/notes/{id}, /api/files/{id}.{ext}, /api/blob
 * and /api/save. Preserve the nb_pw cookie, send exact Origin on POST, and use X-Rev for
 * optimistic concurrency. The backend is not yet implemented against D1 in this branch.
 *
 * HTTP transport/JSON dependencies remain platform HttpURLConnection and org.json.
 */
interface CloudRepository
