package com.example.amoledgallery.cloud.client

import android.util.Base64
import android.util.Base64OutputStream
import com.example.amoledgallery.cloud.CloudApiContract
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URLEncoder
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.Locale
import javax.net.ssl.HttpsURLConnection

enum class CloudErrorKind {
    INVALID_ORIGIN,
    INVALID_CREDENTIALS,
    SESSION_REQUIRED,
    SESSION_EXPIRED,
    ORIGIN_REJECTED,
    INVALID_REQUEST,
    CONTENT_LENGTH_REQUIRED,
    REVISION_CONFLICT,
    TOO_LARGE,
    RANGE_NOT_SATISFIABLE,
    SERVICE_UNAVAILABLE,
    NETWORK,
    HTTP,
    INVALID_RESPONSE
}

/** Safe, typed API failure. Response bodies, credentials and note/file contents are never retained. */
class CloudApiException(
    val kind: CloudErrorKind,
    val statusCode: Int? = null,
    message: String,
    cause: Throwable? = null
) : IOException(message, cause)

internal data class CloudIndexResponse(
    val indexJson: String,
    val revision: String
)

internal class CloudHttpClient(
    private val origin: CloudOrigin,
    private val cookieStore: SecureCookieStore
) {
    fun login(password: CharArray): Long {
        try {
            require(password.isNotEmpty() && password.size <= 256) {
                "Enter a password with 1–256 characters."
            }
            val payload = JSONObject()
                .put("password", String(password))
                .toString()
                .toByteArray(StandardCharsets.UTF_8)
            val response = request(
                method = "POST",
                path = CloudApiContract.LOGIN_PATH,
                accept = ACCEPT_JSON,
                body = payload,
                authenticated = false
            )
            val json = parseJson(response.body)
            require(json.optBoolean("ok", false)) { "The server did not confirm sign-in." }

            val setCookie = response.headers.entries
                .filter { it.key.equals("Set-Cookie", ignoreCase = true) }
                .flatMap { it.value.orEmpty() }
                .firstOrNull { it.trimStart().startsWith("${CloudApiContract.SESSION_COOKIE}=") }
                ?: throw CloudApiException(
                    CloudErrorKind.INVALID_RESPONSE,
                    message = "The sign-in response did not contain the required session cookie."
                )
            val cookie = parseSessionCookie(setCookie)
            val expiresAt = System.currentTimeMillis() +
                CloudApiContract.SESSION_MAX_AGE_SECONDS * 1000L
            cookieStore.write(origin.value, cookie, expiresAt)
            return expiresAt
        } finally {
            password.fill('\u0000')
        }
    }

    /** Returns null when no cookie exists or the server rejects/has expired it. */
    fun validateSession(): Long? {
        val saved = cookieStore.read(origin.value) ?: return null
        return try {
            val response = request(
                method = "GET",
                path = CloudApiContract.SESSION_PATH,
                accept = ACCEPT_JSON,
                body = null,
                authenticated = true
            )
            if (parseJson(response.body).optBoolean("ok", false)) saved.expiresAtEpochMs else null
        } catch (error: CloudApiException) {
            if (error.kind == CloudErrorKind.SESSION_EXPIRED ||
                error.kind == CloudErrorKind.SESSION_REQUIRED
            ) {
                null
            } else {
                throw error
            }
        }
    }

    fun logout() {
        try {
            if (cookieStore.read(origin.value) != null) {
                request(
                    method = "POST",
                    path = CloudApiContract.LOGOUT_PATH,
                    accept = ACCEPT_JSON,
                    body = EMPTY_JSON,
                    authenticated = true
                )
            }
        } finally {
            cookieStore.clear()
        }
    }

    fun fetchIndex(): CloudIndexResponse {
        val response = request(
            method = "GET",
            path = CloudApiContract.INDEX_PATH,
            accept = ACCEPT_JSON,
            body = null,
            authenticated = true
        )
        val revision = CloudIndexRevision.require(response.header(CloudApiContract.REVISION_HEADER))
        return CloudIndexResponse(String(response.body, StandardCharsets.UTF_8), revision)
    }

    fun fetchNote(id: String): String {
        val response = request(
            method = "GET",
            path = CloudApiContract.notePath(id),
            accept = ACCEPT_TEXT,
            body = null,
            authenticated = true
        )
        return String(response.body, StandardCharsets.UTF_8)
    }

    fun save(payload: ByteArray): String {
        if (payload.size > MAX_SAVE_BODY_BYTES) {
            throw CloudApiException(CloudErrorKind.TOO_LARGE, statusCode = 413, message = "The archive save is too large.")
        }
        val response = request(
            method = "POST",
            path = CloudApiContract.SAVE_PATH,
            accept = ACCEPT_JSON,
            body = payload,
            authenticated = true
        )
        val revision = parseJson(response.body).optString("rev", "")
        return CloudIndexRevision.require(revision)
    }

    /**
     * Stages a file without buffering its base64 representation in memory.
     * Fixed-length mode sends Content-Length and never falls back to chunked transfer.
     */
    fun stageBlob(file: File, onProgress: ((transferred: Long, total: Long) -> Unit)? = null): String {
        if (!file.isFile || !file.canRead()) {
            throw CloudApiException(CloudErrorKind.INVALID_REQUEST, message = "The selected file cannot be read.")
        }
        val size = file.length()
        if (size > MAX_ORIGINAL_FILE_BYTES) {
            throw CloudApiException(CloudErrorKind.TOO_LARGE, statusCode = 413, message = "Files must be 25 MiB or smaller.")
        }

        val prefix = """{"content":""" + "\""
        val suffix = """","encoding":"base64"}"""
        val encodedLength = ((size + 2L) / 3L) * 4L
        val requestLength = prefix.toByteArray(StandardCharsets.UTF_8).size.toLong() +
            encodedLength + suffix.toByteArray(StandardCharsets.UTF_8).size.toLong()
        if (requestLength > MAX_BLOB_BODY_BYTES) {
            throw CloudApiException(CloudErrorKind.TOO_LARGE, statusCode = 413, message = "The encoded upload is too large.")
        }

        val connection = openConnection("POST", CloudApiContract.BLOB_PATH, ACCEPT_JSON)
        try {
            attachSessionCookie(connection)
            connection.setRequestProperty(CloudApiContract.ORIGIN_HEADER, origin.value)
            connection.setRequestProperty(CloudApiContract.CONTENT_TYPE_HEADER, CloudApiContract.JSON_CONTENT_TYPE)
            connection.doOutput = true
            connection.setFixedLengthStreamingMode(requestLength)

            connection.outputStream.use { output ->
                output.write(prefix.toByteArray(StandardCharsets.UTF_8))
                val base64 = Base64OutputStream(output, Base64.NO_WRAP, true)
                var transferred = 0L
                FileInputStream(file).use { input ->
                    val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        base64.write(buffer, 0, count)
                        transferred += count
                        onProgress?.invoke(transferred, size)
                    }
                }
                base64.close()
                if (transferred != size) {
                    throw IOException("The selected file changed while it was being uploaded.")
                }
                output.write(suffix.toByteArray(StandardCharsets.UTF_8))
                output.flush()
            }

            val status = connection.responseCode
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED) cookieStore.clear()
            if (status !in 200..299) {
                readAndDiscardError(connection)
                throw statusException(status, authenticated = true, connection.getHeaderField("Content-Range"))
            }
            val responseBody = connection.inputStream.use { readLimited(it, MAX_SMALL_RESPONSE_BYTES) }
            val stagingId = parseJson(responseBody).optString("sha", "")
            if (!STAGING_ID.matches(stagingId)) {
                throw CloudApiException(
                    CloudErrorKind.INVALID_RESPONSE,
                    statusCode = status,
                    message = "The server returned an invalid staging identifier."
                )
            }
            return stagingId
        } catch (error: CloudApiException) {
            throw error
        } catch (error: Exception) {
            throw networkException(error)
        } finally {
            connection.disconnect()
        }
    }

    /** Opens an authenticated file stream. The caller owns and must close the returned handle. */
    fun openFile(
        id: String,
        extension: String,
        originalName: String? = null,
        download: Boolean = false,
        range: String? = null
    ): CloudFileResponse {
        require(range == null || VALID_RANGE.matches(range)) { "Use a single valid HTTP bytes range." }
        val basePath = CloudApiContract.filePath(id, extension, download)
        val encodedName = originalName?.let {
            URLEncoder.encode(it, "UTF-8").replace("+", "%20")
        }
        val path = if (encodedName == null) {
            basePath
        } else {
            basePath + if (basePath.contains('?')) "&name=$encodedName" else "?name=$encodedName"
        }
        val connection = openConnection("GET", path, ACCEPT_ANY)
        try {
            attachSessionCookie(connection)
            if (range != null) connection.setRequestProperty("Range", range)
            val status = connection.responseCode
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED) cookieStore.clear()
            if (status !in 200..299) {
                readAndDiscardError(connection)
                throw statusException(status, authenticated = true, connection.getHeaderField("Content-Range"))
            }
            val stream = try {
                connection.inputStream
            } catch (_: IOException) {
                ByteArrayInputStream(ByteArray(0))
            }
            return CloudFileResponse(
                statusCode = status,
                contentLength = connection.getHeaderFieldLong("Content-Length", -1L),
                contentType = connection.getHeaderField("Content-Type"),
                contentRange = connection.getHeaderField("Content-Range"),
                inputStream = stream,
                connection = connection
            )
        } catch (error: CloudApiException) {
            connection.disconnect()
            throw error
        } catch (error: Exception) {
            connection.disconnect()
            throw networkException(error)
        }
    }

    private fun request(
        method: String,
        path: String,
        accept: String,
        body: ByteArray?,
        authenticated: Boolean
    ): HttpResponse {
        val connection = openConnection(method, path, accept)
        try {
            if (authenticated) attachSessionCookie(connection)
            if (method == "POST") {
                connection.setRequestProperty(CloudApiContract.ORIGIN_HEADER, origin.value)
                connection.setRequestProperty(CloudApiContract.CONTENT_TYPE_HEADER, CloudApiContract.JSON_CONTENT_TYPE)
            }
            if (body != null) {
                connection.doOutput = true
                connection.setFixedLengthStreamingMode(body.size)
                connection.outputStream.use { it.write(body) }
            }

            val status = connection.responseCode
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED && authenticated) cookieStore.clear()
            if (status !in 200..299) {
                readAndDiscardError(connection)
                throw statusException(status, authenticated, connection.getHeaderField("Content-Range"))
            }
            val response = connection.inputStream.use { readLimited(it, MAX_RESPONSE_BYTES) }
            return HttpResponse(response, connection.headerFields)
        } catch (error: CloudApiException) {
            throw error
        } catch (error: Exception) {
            throw networkException(error)
        } finally {
            connection.disconnect()
        }
    }

    private fun openConnection(method: String, path: String, accept: String): HttpsURLConnection {
        require(path.startsWith("/") && !path.startsWith("//") && !path.contains('\r') && !path.contains('\n'))
        val url = URL(origin.value + path)
        require(url.protocol.equals("https", ignoreCase = true))
        require(url.host.equals(URL(origin.value).host, ignoreCase = true))
        val connection = url.openConnection() as? HttpsURLConnection
            ?: throw CloudApiException(CloudErrorKind.INVALID_ORIGIN, message = "Cloud connections require HTTPS.")
        connection.requestMethod = method
        connection.connectTimeout = CONNECT_TIMEOUT_MS
        connection.readTimeout = READ_TIMEOUT_MS
        connection.useCaches = false
        connection.instanceFollowRedirects = false
        connection.setRequestProperty("Accept", accept)
        return connection
    }

    private fun attachSessionCookie(connection: HttpsURLConnection) {
        val cookie = cookieStore.read(origin.value)
            ?: throw CloudApiException(
                CloudErrorKind.SESSION_REQUIRED,
                statusCode = HttpURLConnection.HTTP_UNAUTHORIZED,
                message = "Sign in to the configured Noodlebin server."
            )
        connection.setRequestProperty(
            CloudApiContract.COOKIE_HEADER,
            "${CloudApiContract.SESSION_COOKIE}=${cookie.value}"
        )
    }

    private fun parseSessionCookie(header: String): String {
        val parts = header.split(';').map(String::trim)
        val first = parts.firstOrNull().orEmpty()
        val prefix = "${CloudApiContract.SESSION_COOKIE}="
        if (!first.startsWith(prefix)) {
            throw CloudApiException(CloudErrorKind.INVALID_RESPONSE, message = "The server returned an unexpected session cookie.")
        }
        val attributes = parts.drop(1).associate { part ->
            val separator = part.indexOf('=')
            if (separator < 0) part.lowercase(Locale.ROOT) to "" else
                part.substring(0, separator).trim().lowercase(Locale.ROOT) to part.substring(separator + 1).trim()
        }
        val cookie = first.substring(prefix.length)
        val secure = parts.any { it.equals("Secure", ignoreCase = true) }
        val httpOnly = parts.any { it.equals("HttpOnly", ignoreCase = true) }
        val sameSite = attributes["samesite"].orEmpty()
        if (cookie.isBlank() || attributes.containsKey("domain") ||
            attributes["path"] != "/" ||
            attributes["max-age"] != CloudApiContract.SESSION_MAX_AGE_SECONDS.toString() ||
            !secure || !httpOnly || !sameSite.equals("Strict", ignoreCase = true)
        ) {
            throw CloudApiException(
                CloudErrorKind.INVALID_RESPONSE,
                message = "The server session cookie did not match the required secure host-only policy."
            )
        }
        return cookie
    }

    private fun statusException(status: Int, authenticated: Boolean, contentRange: String?): CloudApiException {
        val kind = when (status) {
            HttpURLConnection.HTTP_BAD_REQUEST -> CloudErrorKind.INVALID_REQUEST
            HttpURLConnection.HTTP_UNAUTHORIZED ->
                if (authenticated) CloudErrorKind.SESSION_EXPIRED else CloudErrorKind.INVALID_CREDENTIALS
            HttpURLConnection.HTTP_FORBIDDEN -> CloudErrorKind.ORIGIN_REJECTED
            411 -> CloudErrorKind.CONTENT_LENGTH_REQUIRED
            HttpURLConnection.HTTP_CONFLICT -> CloudErrorKind.REVISION_CONFLICT
            HttpURLConnection.HTTP_ENTITY_TOO_LARGE -> CloudErrorKind.TOO_LARGE
            416 -> CloudErrorKind.RANGE_NOT_SATISFIABLE
            HttpURLConnection.HTTP_UNAVAILABLE -> CloudErrorKind.SERVICE_UNAVAILABLE
            else -> CloudErrorKind.HTTP
        }
        val message = when (kind) {
            CloudErrorKind.INVALID_REQUEST -> "The server rejected the request."
            CloudErrorKind.INVALID_CREDENTIALS -> "The password was not accepted."
            CloudErrorKind.SESSION_EXPIRED -> "The session expired. Sign in again."
            CloudErrorKind.SESSION_REQUIRED -> "Sign in to continue."
            CloudErrorKind.ORIGIN_REJECTED -> "The server rejected the request origin. Check the configured HTTPS origin."
            CloudErrorKind.CONTENT_LENGTH_REQUIRED -> "The server requires a fixed Content-Length upload."
            CloudErrorKind.REVISION_CONFLICT -> "The archive changed on the server. Your local edits were retained for reconciliation."
            CloudErrorKind.TOO_LARGE -> "The request exceeds the server's size limit."
            CloudErrorKind.RANGE_NOT_SATISFIABLE -> "The requested file range is not available${contentRange?.let { " ($it)" } ?: ""}."
            CloudErrorKind.SERVICE_UNAVAILABLE -> "The cloud storage service is temporarily unavailable."
            else -> "The server returned HTTP $status."
        }
        return CloudApiException(kind, status, message)
    }

    private fun readAndDiscardError(connection: HttpURLConnection) {
        val stream = connection.errorStream ?: runCatching { connection.inputStream }.getOrNull() ?: return
        stream.use { readLimited(it, MAX_ERROR_BODY_BYTES) }
    }

    private fun parseJson(body: ByteArray): JSONObject = try {
        JSONObject(String(body, StandardCharsets.UTF_8))
    } catch (error: Exception) {
        throw CloudApiException(
            CloudErrorKind.INVALID_RESPONSE,
            message = "The server returned an invalid JSON response.",
            cause = error
        )
    }

    private fun readLimited(input: InputStream, maximumBytes: Int): ByteArray {
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        var total = 0
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            total += count
            if (total > maximumBytes) {
                throw CloudApiException(
                    CloudErrorKind.TOO_LARGE,
                    message = "The server response exceeds the client safety limit."
                )
            }
            output.write(buffer, 0, count)
        }
        return output.toByteArray()
    }

    private fun networkException(error: Exception): CloudApiException =
        if (error is CloudApiException) error else CloudApiException(
            CloudErrorKind.NETWORK,
            message = "Could not connect to the configured Noodlebin server.",
            cause = error
        )

    private data class HttpResponse(
        val body: ByteArray,
        val headers: Map<String?, List<String>?>
    ) {
        fun header(name: String): String? = headers.entries
            .firstOrNull { it.key?.equals(name, ignoreCase = true) == true }
            ?.value?.firstOrNull()
    }

    private companion object {
        const val CONNECT_TIMEOUT_MS = 15_000
        const val READ_TIMEOUT_MS = 30_000
        const val MAX_RESPONSE_BYTES = 24 * 1024 * 1024
        const val MAX_SMALL_RESPONSE_BYTES = 64 * 1024
        const val MAX_ERROR_BODY_BYTES = 16 * 1024
        const val MAX_ORIGINAL_FILE_BYTES = 25L * 1024L * 1024L
        const val MAX_BLOB_BODY_BYTES = 34L * 1024L * 1024L
        const val MAX_SAVE_BODY_BYTES = 24 * 1024 * 1024
        const val ACCEPT_JSON = "application/json"
        const val ACCEPT_TEXT = "text/plain"
        const val ACCEPT_ANY = "*/*"
        val EMPTY_JSON = "{}".toByteArray(StandardCharsets.UTF_8)
        val STAGING_ID = Regex("^[0-9a-f]{40}$")
        val VALID_RANGE = Regex("^bytes=(?:[0-9]+-[0-9]*|-[0-9]+)$")
    }
}

private object CloudIndexRevision {
    private val pattern = Regex("^[0-9a-f]{32}$")
    fun require(value: String?): String {
        require(value != null && pattern.matches(value)) {
            "The server did not return a valid 32-character revision."
        }
        return value
    }
}

/** Owns a streaming response and the underlying HTTP connection. Close it to release both. */
class CloudFileResponse internal constructor(
    val statusCode: Int,
    val contentLength: Long,
    val contentType: String?,
    val contentRange: String?,
    val inputStream: InputStream,
    private val connection: HttpURLConnection
) : AutoCloseable {
    override fun close() {
        runCatching { inputStream.close() }
        connection.disconnect()
    }
}
