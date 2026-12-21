package com.example.amoledgallery.cloud

import android.content.Context
import androidx.work.WorkManager

/**
 * WorkManager-backed queue for Noodlebin API v1 file transfers.
 *
 * Upload flow: POST /api/blob with base64 file content to obtain an opaque staging ID, then include
 * that ID in POST /api/save under blobs[].sha. Preserve the ID for retries; re-stage if it expires.
 * Store queue metadata locally, never passwords or plaintext session cookies.
 *
 * See docs/api/contract-v1.md for size limits, fixed Content-Length and revision conflict behavior.
 */
@Suppress("unused")
class UploadQueue(context: Context) {
    internal val workManager: WorkManager =
        WorkManager.getInstance(context.applicationContext)
}
