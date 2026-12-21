package com.example.amoledgallery.cloud

/**
 * Validated v1 cookie-session status. The opaque cookie itself is deliberately absent from this
 * model and is held only by the Keystore-backed client credential store.
 */
data class CloudSession(
    val isAuthenticated: Boolean = false,
    val expiresAtEpochMs: Long? = null,
    val requiresValidation: Boolean = false
)
