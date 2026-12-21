package com.example.amoledgallery.cloud

/**
 * Authentication state for Noodlebin API v1.
 *
 * The credential is the host-only `nb_pw` HttpOnly cookie issued by POST /api/auth/login.
 * The server cookie is signed, expires after 14 days and has no refresh endpoint. Keep the cookie
 * outside this model in an Android Keystore-encrypted store; never retain the password.
 *
 * See docs/api/contract-v1.md for the complete cookie, Origin, expiry and logout requirements.
 */
data class CloudSession(
    val isAuthenticated: Boolean = false
)
