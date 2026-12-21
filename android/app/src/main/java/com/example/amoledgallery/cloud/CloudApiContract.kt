package com.example.amoledgallery.cloud

/**
 * Stable v1 endpoint/header constants shared by all native Noodlebin API calls.
 * See docs/api/contract-v1.md before introducing or changing a wire value.
 */
internal object CloudApiContract {
    const val SESSION_COOKIE = "nb_pw"
    const val SESSION_MAX_AGE_SECONDS = 14 * 24 * 60 * 60
    const val REVISION_HEADER = "X-Rev"
    const val ORIGIN_HEADER = "Origin"
    const val COOKIE_HEADER = "Cookie"
    const val CONTENT_TYPE_HEADER = "Content-Type"
    const val JSON_CONTENT_TYPE = "application/json"

    const val LOGIN_PATH = "/api/auth/login"
    const val SESSION_PATH = "/api/auth/me"
    const val LOGOUT_PATH = "/api/auth/logout"
    const val INDEX_PATH = "/api/index"
    const val BLOB_PATH = "/api/blob"
    const val SAVE_PATH = "/api/save"

    fun notePath(id: String): String {
        require(NODE_ID.matches(id)) { "Invalid Noodlebin node ID" }
        return "/api/notes/$id"
    }

    fun filePath(id: String, extension: String, download: Boolean = false): String {
        require(NODE_ID.matches(id)) { "Invalid Noodlebin node ID" }
        require(FILE_EXTENSION.matches(extension)) { "Invalid Noodlebin file extension" }
        val suffix = if (download) "?dl=1" else ""
        return "/api/files/$id.$extension$suffix"
    }

    private val NODE_ID = Regex("^[a-z0-9]{8,16}$")
    private val FILE_EXTENSION = Regex("^[a-z0-9]{1,8}$")
}
