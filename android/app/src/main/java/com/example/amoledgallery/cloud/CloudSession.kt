package com.example.amoledgallery.cloud

/**
 * In-memory authentication state only.
 *
 * Token format, refresh semantics and secure persistence remain intentionally undefined until the
 * backend authentication contract is approved. Do not put credentials in this model.
 */
data class CloudSession(
    val isAuthenticated: Boolean = false
)
