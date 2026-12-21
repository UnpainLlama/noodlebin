package com.example.amoledgallery.cloud

import android.content.Context
import androidx.work.WorkManager

/**
 * WorkManager-backed upload scheduling entry point.
 *
 * Queue semantics and worker payloads are intentionally not guessed before the upload API contract
 * is defined. WorkManager is the only added Android dependency for this integration.
 */
@Suppress("unused")
class UploadQueue(context: Context) {
    internal val workManager: WorkManager =
        WorkManager.getInstance(context.applicationContext)
}
