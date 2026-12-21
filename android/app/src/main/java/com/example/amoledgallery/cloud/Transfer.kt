package com.example.amoledgallery.cloud

/** Lifecycle for a queued cloud transfer. */
enum class TransferState {
    QUEUED,
    RUNNING,
    SUCCEEDED,
    FAILED,
    CANCELLED
}

/** Sanitized, user-safe failure details. Never store raw exceptions, response bodies or tokens here. */
data class TransferFailure(
    val code: String,
    val userMessage: String
)

/**
 * Stable transfer identity and observable progress.
 *
 * [id] remains stable across retries. Unknown or empty totals produce zero progress rather than
 * pretending the transfer is complete.
 */
data class Transfer(
    val id: String,
    val state: TransferState,
    val bytesTransferred: Long = 0L,
    val totalBytes: Long? = null,
    val retryable: Boolean = false,
    val failure: TransferFailure? = null
) {
    val progress: Float
        get() = totalBytes
            ?.takeIf { it > 0L }
            ?.let { (bytesTransferred.toFloat() / it).coerceIn(0f, 1f) }
            ?: 0f
}
