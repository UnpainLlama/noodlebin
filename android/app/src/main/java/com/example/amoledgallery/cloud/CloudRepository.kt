package com.example.amoledgallery.cloud

import android.net.Uri
import com.example.amoledgallery.cloud.client.CloudApiException
import com.example.amoledgallery.cloud.client.CloudFileResponse
import com.example.amoledgallery.cloud.client.CloudErrorKind
import java.io.File
import kotlinx.coroutines.flow.StateFlow

/** Immutable v1 snapshot paired with the exact X-Rev returned by the API. */
data class CloudIndexSnapshot(
    val nodes: List<CloudNode>,
    val revision: String,
    val fetchedAtEpochMs: Long,
    val isFromCache: Boolean = false
)

enum class CloudConnectivity {
    AVAILABLE,
    UNAVAILABLE,
    UNKNOWN
}

data class CloudRepositoryError(
    val kind: CloudErrorKind,
    val statusCode: Int?,
    val message: String
)

/** Retains the attempted local version and separately exposes the latest server version. */
data class CloudArchiveConflict(
    val attemptedRevision: String,
    val localNodes: List<CloudNode>,
    val serverSnapshot: CloudIndexSnapshot?,
    val noteId: String? = null,
    val localNoteHtml: String? = null,
    val serverNoteHtml: String? = null,
    val localNoteWrites: List<CloudNoteWrite> = emptyList(),
    val localBlobs: List<CloudBlobCommit> = emptyList(),
    val localDeletes: List<String> = emptyList()
)

data class CloudRepositoryState(
    val session: CloudSession = CloudSession(),
    val snapshot: CloudIndexSnapshot? = null,
    val isLoading: Boolean = false,
    val isSaving: Boolean = false,
    val isOffline: Boolean = false,
    val connectivity: CloudConnectivity = CloudConnectivity.UNKNOWN,
    val lastError: CloudRepositoryError? = null,
    val conflict: CloudArchiveConflict? = null
) {
    val nodes: List<CloudNode>
        get() = snapshot?.nodes.orEmpty()
}

data class CloudNoteWrite(
    val id: String,
    val html: String
)

/** The opaque staging ID must be retained unchanged until the matching /api/save succeeds. */
data class CloudStagedBlob(
    val stagingId: String,
    val sizeBytes: Long
)

/** Commit reference for a previously staged /api/blob response. */
data class CloudBlobCommit(
    val path: String,
    val stagingId: String
)

/**
 * Client-side boundary shared by cloud UI and transfer/viewer agents.
 * All suspend methods perform blocking HttpURLConnection work on Dispatchers.IO.
 */
interface CloudRepository {
    val state: StateFlow<CloudRepositoryState>
    val configuredOrigin: String?

    suspend fun configureOrigin(origin: String)
    suspend fun restoreSession(): Boolean
    suspend fun signIn(password: CharArray)
    suspend fun signOut()

    suspend fun refresh(): CloudIndexSnapshot
    suspend fun loadNote(id: String): String
    suspend fun saveNote(id: String, html: String): CloudIndexSnapshot

    /**
     * Publishes the complete node index and any related note writes, staged blob references and
     * deletes in one revision-checked /api/save operation.
     */
    suspend fun saveArchive(
        nodes: List<CloudNode>,
        noteWrites: List<CloudNoteWrite> = emptyList(),
        blobs: List<CloudBlobCommit> = emptyList(),
        deletes: List<String> = emptyList()
    ): CloudIndexSnapshot

    /** Stage a local file via fixed-length POST /api/blob. Does not create/publish a file node. */
    suspend fun stageFile(
        file: File,
        onProgress: ((transferred: Long, total: Long) -> Unit)? = null
    ): CloudStagedBlob

    /** Copies a content URI into a temporary private file before fixed-length staging. */
    suspend fun stageContentUri(
        uri: Uri,
        onProgress: ((transferred: Long, total: Long) -> Unit)? = null
    ): CloudStagedBlob

    /** Opens an authenticated streaming GET /api/files request. Caller must close the response. */
    suspend fun openFile(
        id: String,
        extension: String,
        originalName: String? = null,
        download: Boolean = false,
        range: String? = null
    ): CloudFileResponse

    fun clearConflict()
}

/** Shared process instance so settings, notes and downstream cloud screens use one state stream. */
object CloudRepositoryProvider {
    @Volatile
    private var instance: CloudRepository? = null

    fun get(context: android.content.Context): CloudRepository =
        instance ?: synchronized(this) {
            instance ?: com.example.amoledgallery.cloud.client.DefaultCloudRepository(
                context.applicationContext
            ).also { instance = it }
        }
}
