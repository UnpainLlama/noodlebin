package com.example.amoledgallery.cloud

/**
 * Private file access through GET /api/files/{id}.{extension}?name=...&dl=1.
 *
 * Files are served by the authenticated Pages API from private R2. Never construct direct/public
 * R2 URLs. Stream downloads and follow the content-disposition and MIME policy in
 * docs/api/contract-v1.md.
 */
class CloudFiles
