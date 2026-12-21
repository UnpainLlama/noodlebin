package com.example.amoledgallery.cloud.client

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import com.example.amoledgallery.cloud.CloudArchiveConflict
import com.example.amoledgallery.cloud.CloudBlobCommit
import com.example.amoledgallery.cloud.CloudConnectivity
import com.example.amoledgallery.cloud.CloudIndexSnapshot
import com.example.amoledgallery.cloud.CloudNode
import com.example.amoledgallery.cloud.CloudNoteWrite
import com.example.amoledgallery.cloud.CloudRepository
import com.example.amoledgallery.cloud.CloudRepositoryError
import com.example.amoledgallery.cloud.CloudRepositoryState
import com.example.amoledgallery.cloud.CloudSession
import com.example.amoledgallery.cloud.CloudStagedBlob
import java.io.File
import java.io.FileOutputStream
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/**
 * Native Noodlebin v1 repository. Index cache and origin preferences contain no credentials;
 * session credentials are delegated to SecureCookieStore.
 */
class DefaultCloudRepository(context: Context) : CloudRepository {
    private val appContext = context.applicationContext
    private val preferences = appContext.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)
    private val cookieStore = SecureCookieStore(appContext)
    private val cacheFile = File(File(appContext.filesDir, CACHE_DIRECTORY), CACHE_FILE_NAME)
    private val saveMutex = Mutex()

    @Volatile
    private var origin: CloudOrigin? = loadConfiguredOrigin()

    private val mutableState = MutableStateFlow(initialState())
    override val state: StateFlow<CloudRepositoryState> = mutableState.asStateFlow()

    override val configuredOrigin: String?
        get() = origin?.value

    override suspend fun configureOrigin(origin: String) {
        val parsed = try {
            CloudOrigin.parse(origin)
        } catch (error: IllegalArgumentException) {
            throw CloudApiException(CloudErrorKind.INVALID_ORIGIN, message = error.message ?: "Invalid HTTPS origin.", cause = error)
        }

        withContext(Dispatchers.IO) {
            val previous = this@DefaultCloudRepository.origin
            if (previous?.value != parsed.value) {
                // A credential is bound to one exact origin. Never carry it across host changes.
                cookieStore.clear()
                this@DefaultCloudRepository.origin = parsed
                preferences.edit().putString(KEY_ORIGIN, parsed.value).commit()
                val cached = readCache(parsed)
                mutableState.value = CloudRepositoryState(
                    snapshot = cached,
                    isOffline = cached != null,
                    connectivity = detectConnectivity()
                )
            } else {
                preferences.edit().putString(KEY_ORIGIN, parsed.value).commit()
            }
        }
    }

    override suspend fun restoreSession(): Boolean {
        if (origin == null) return false
        return try {
            val expiry = withContext(Dispatchers.IO) { client().validateSession() }
            mutableState.value = mutableState.value.copy(
                session = if (expiry == null) CloudSession() else CloudSession(
                    isAuthenticated = true,
                    expiresAtEpochMs = expiry,
                    requiresValidation = false
                ),
                connectivity = detectConnectivity(),
                isOffline = expiry == null && mutableState.value.snapshot != null && !hasNetwork(),
                lastError = null
            )
            expiry != null
        } catch (error: Exception) {
            recordFailure(error)
            throw error
        }
    }

    override suspend fun signIn(password: CharArray) {
        try {
            val expiry = withContext(Dispatchers.IO) { client().login(password) }
            mutableState.value = mutableState.value.copy(
                session = CloudSession(
                    isAuthenticated = true,
                    expiresAtEpochMs = expiry,
                    requiresValidation = false
                ),
                connectivity = detectConnectivity(),
                isOffline = false,
                lastError = null,
                conflict = null
            )
        } catch (error: Exception) {
            recordFailure(error)
            throw error
        } finally {
            password.fill('\u0000')
        }
    }

    override suspend fun signOut() {
        val remoteFailure = withContext(Dispatchers.IO) {
            runCatching { origin?.let { client().logout() } }.exceptionOrNull()
        }
        cookieStore.clear()
        mutableState.value = mutableState.value.copy(
            session = CloudSession(),
            isOffline = !hasNetwork() && mutableState.value.snapshot != null,
            connectivity = detectConnectivity(),
            lastError = remoteFailure?.let(::repositoryError),
            conflict = null
        )
    }

    override suspend fun refresh(): CloudIndexSnapshot = saveMutex.withLock {
        mutableState.value = mutableState.value.copy(
            isLoading = true,
            lastError = null,
            connectivity = detectConnectivity()
        )
        try {
            val response = withContext(Dispatchers.IO) { client().fetchIndex() }
            val nodes = decodeIndex(response.indexJson)
            val snapshot = CloudIndexSnapshot(
                nodes = nodes,
                revision = response.revision,
                fetchedAtEpochMs = System.currentTimeMillis(),
                isFromCache = false
            )
            withContext(Dispatchers.IO) { writeCache(origin ?: throw missingOrigin(), response.indexJson, snapshot.revision) }
            mutableState.value = mutableState.value.copy(
                snapshot = snapshot,
                isLoading = false,
                isOffline = false,
                connectivity = detectConnectivity(),
                lastError = null,
                conflict = null
            )
            snapshot
        } catch (error: Exception) {
            recordFailure(error, loading = false)
            throw error
        }
    }

    override suspend fun loadNote(id: String): String {
        return try {
            withContext(Dispatchers.IO) { client().fetchNote(id) }
        } catch (error: Exception) {
            recordFailure(error)
            throw error
        }
    }

    override suspend fun saveNote(id: String, html: String): CloudIndexSnapshot {
        requireNodeId(id)
        require(html.length <= MAX_NOTE_CHARACTERS) { "The note exceeds the v1 size limit." }
        val currentNodes = state.value.snapshot?.nodes
            ?: throw CloudApiException(CloudErrorKind.INVALID_REQUEST, message = "Refresh the archive before saving a note.")
        require(currentNodes.any { it.id == id && it.kind.wireValue == "note" }) {
            "Only an existing note can be saved."
        }
        return saveChanges(
            nodes = currentNodes,
            noteWrites = listOf(CloudNoteWrite(id, html)),
            blobs = emptyList(),
            deletes = emptyList(),
            localNoteId = id,
            localNoteHtml = html
        )
    }

    override suspend fun saveArchive(
        nodes: List<CloudNode>,
        noteWrites: List<CloudNoteWrite>,
        blobs: List<CloudBlobCommit>,
        deletes: List<String>
    ): CloudIndexSnapshot = saveChanges(
        nodes = nodes,
        noteWrites = noteWrites,
        blobs = blobs,
        deletes = deletes,
        localNoteId = null,
        localNoteHtml = null
    )

    override suspend fun stageFile(
        file: File,
        onProgress: ((transferred: Long, total: Long) -> Unit)?
    ): CloudStagedBlob {
        return try {
            val stagingId = withContext(Dispatchers.IO) { client().stageBlob(file, onProgress) }
            CloudStagedBlob(stagingId, file.length())
        } catch (error: Exception) {
            recordFailure(error)
            throw error
        }
    }

    override suspend fun stageContentUri(
        uri: Uri,
        onProgress: ((transferred: Long, total: Long) -> Unit)?
    ): CloudStagedBlob {
        return try {
            withContext(Dispatchers.IO) {
                val temporary = File.createTempFile("noodlebin-stage-", ".bin", appContext.cacheDir)
                try {
                    val input = appContext.contentResolver.openInputStream(uri)
                        ?: throw CloudApiException(CloudErrorKind.INVALID_REQUEST, message = "The selected content cannot be opened.")
                    var total = 0L
                    input.use { source ->
                        FileOutputStream(temporary).use { target ->
                            val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                            while (true) {
                                val count = source.read(buffer)
                                if (count < 0) break
                                total += count
                                if (total > MAX_ORIGINAL_FILE_BYTES) {
                                    throw CloudApiException(
                                        CloudErrorKind.TOO_LARGE,
                                        statusCode = 413,
                                        message = "Files must be 25 MiB or smaller."
                                    )
                                }
                                target.write(buffer, 0, count)
                            }
                        }
                    }
                    val stagingId = client().stageBlob(temporary, onProgress)
                    CloudStagedBlob(stagingId, total)
                } finally {
                    temporary.delete()
                }
            }
        } catch (error: Exception) {
            recordFailure(error)
            throw error
        }
    }

    override suspend fun openFile(
        id: String,
        extension: String,
        originalName: String?,
        download: Boolean,
        range: String?
    ): CloudFileResponse {
        return try {
            withContext(Dispatchers.IO) {
                client().openFile(id, extension, originalName, download, range)
            }
        } catch (error: Exception) {
            recordFailure(error)
            throw error
        }
    }

    override fun clearConflict() {
        mutableState.value = mutableState.value.copy(conflict = null)
    }

    private suspend fun saveChanges(
        nodes: List<CloudNode>,
        noteWrites: List<CloudNoteWrite>,
        blobs: List<CloudBlobCommit>,
        deletes: List<String>,
        localNoteId: String?,
        localNoteHtml: String?
    ): CloudIndexSnapshot = saveMutex.withLock {
        val before = state.value.snapshot
            ?: throw CloudApiException(CloudErrorKind.INVALID_REQUEST, message = "Refresh the archive before saving changes.")
        if (!state.value.session.isAuthenticated) {
            throw CloudApiException(CloudErrorKind.SESSION_REQUIRED, statusCode = 401, message = "Sign in before saving changes.")
        }

        val indexJson = CloudIndexCodec.encode(nodes)
        val payload = buildSavePayload(before.revision, indexJson, noteWrites, blobs, deletes)
        mutableState.value = mutableState.value.copy(isSaving = true, lastError = null)
        try {
            val newRevision = withContext(Dispatchers.IO) { client().save(payload) }
            val snapshot = CloudIndexSnapshot(
                nodes = nodes.toList(),
                revision = newRevision,
                fetchedAtEpochMs = System.currentTimeMillis(),
                isFromCache = false
            )
            withContext(Dispatchers.IO) {
                writeCache(origin ?: throw missingOrigin(), indexJson, newRevision)
            }
            mutableState.value = mutableState.value.copy(
                snapshot = snapshot,
                isSaving = false,
                isOffline = false,
                connectivity = detectConnectivity(),
                lastError = null,
                conflict = null
            )
            snapshot
        } catch (error: Exception) {
            if (error is CloudApiException && error.kind == CloudErrorKind.REVISION_CONFLICT) {
                val latest = withContext(Dispatchers.IO) {
                    runCatching {
                        val response = client().fetchIndex()
                        CloudIndexSnapshot(
                            nodes = decodeIndex(response.indexJson),
                            revision = response.revision,
                            fetchedAtEpochMs = System.currentTimeMillis(),
                            isFromCache = false
                        ) to response.indexJson
                    }.getOrNull()
                }
                val serverNote = if (localNoteId != null) {
                    withContext(Dispatchers.IO) { runCatching { client().fetchNote(localNoteId) }.getOrNull() }
                } else {
                    null
                }
                if (latest != null) {
                    withContext(Dispatchers.IO) {
                        writeCache(origin ?: throw missingOrigin(), latest.second, latest.first.revision)
                    }
                }
                mutableState.value = mutableState.value.copy(
                    snapshot = latest?.first ?: mutableState.value.snapshot,
                    conflict = CloudArchiveConflict(
                        attemptedRevision = before.revision,
                        localNodes = nodes.toList(),
                        serverSnapshot = latest?.first,
                        noteId = localNoteId,
                        localNoteHtml = localNoteHtml,
                        serverNoteHtml = serverNote,
                        localNoteWrites = noteWrites.toList(),
                        localBlobs = blobs.toList(),
                        localDeletes = deletes.toList()
                    ),
                    isOffline = latest == null && !hasNetwork(),
                    connectivity = detectConnectivity(),
                    lastError = repositoryError(error)
                )
            } else {
                recordFailure(error)
            }
            throw error
        } finally {
            mutableState.value = mutableState.value.copy(isSaving = false)
        }
    }

    private fun buildSavePayload(
        revision: String,
        indexJson: String,
        noteWrites: List<CloudNoteWrite>,
        blobs: List<CloudBlobCommit>,
        deletes: List<String>
    ): ByteArray {
        require(noteWrites.size <= MAX_NOTE_WRITES) { "A save can contain at most 300 note writes." }
        require(blobs.size <= MAX_BLOB_COMMITS) { "A save can contain at most 100 staged files." }
        require(deletes.size <= MAX_DELETES) { "A save can contain at most 1,000 deletes." }

        val putArray = JSONArray()
        val noteIds = HashSet<String>()
        noteWrites.forEach { write ->
            requireNodeId(write.id)
            require(write.html.length <= MAX_NOTE_CHARACTERS) { "A note exceeds the v1 size limit." }
            require(noteIds.add(write.id)) { "A save cannot write the same note twice." }
            putArray.put(
                JSONObject()
                    .put("path", "notes/${write.id}.html")
                    .put("content", write.html)
            )
        }

        val blobArray = JSONArray()
        val paths = HashSet<String>()
        blobs.forEach { blob ->
            require(FILE_PATH.matches(blob.path)) { "Invalid staged file path." }
            require(STAGING_ID.matches(blob.stagingId)) { "Invalid staging identifier." }
            require(paths.add(blob.path)) { "A save cannot publish the same file path twice." }
            blobArray.put(JSONObject().put("path", blob.path).put("sha", blob.stagingId))
        }

        val deleteArray = JSONArray()
        val deletePaths = HashSet<String>()
        deletes.forEach { path ->
            require(NOTE_PATH.matches(path) || FILE_PATH.matches(path)) { "Invalid delete path." }
            require(deletePaths.add(path)) { "A save cannot delete the same path twice." }
            deleteArray.put(path)
        }

        return JSONObject()
            .put("rev", revision)
            .put("index", indexJson) // The complete index is a JSON string, never a nested object.
            .put("put", putArray)
            .put("blobs", blobArray)
            .put("del", deleteArray)
            .toString()
            .toByteArray(StandardCharsets.UTF_8)
    }

    private fun decodeIndex(indexJson: String): List<CloudNode> = try {
        CloudIndexCodec.decode(indexJson)
    } catch (error: Exception) {
        throw CloudApiException(
            CloudErrorKind.INVALID_RESPONSE,
            message = "The server returned an invalid archive index.",
            cause = error
        )
    }

    private fun client(): CloudHttpClient {
        val configured = origin ?: throw missingOrigin()
        return CloudHttpClient(configured, cookieStore)
    }

    private fun missingOrigin() = CloudApiException(
        CloudErrorKind.INVALID_ORIGIN,
        message = "Configure an HTTPS Noodlebin origin first."
    )

    private fun loadConfiguredOrigin(): CloudOrigin? {
        val saved = preferences.getString(KEY_ORIGIN, null) ?: return null
        return runCatching { CloudOrigin.parse(saved) }.getOrNull()
    }

    private fun initialState(): CloudRepositoryState {
        val cached = origin?.let(::readCache)
        return CloudRepositoryState(
            snapshot = cached,
            isOffline = cached != null,
            connectivity = detectConnectivity()
        )
    }

    private fun readCache(expectedOrigin: CloudOrigin): CloudIndexSnapshot? {
        if (!cacheFile.isFile) return null
        return try {
            val cache = JSONObject(cacheFile.readText(StandardCharsets.UTF_8))
            if (cache.getString("origin") != expectedOrigin.value) return null
            val indexJson = cache.getString("index")
            val revision = cache.getString("revision")
            val nodes = CloudIndexCodec.decode(indexJson)
            CloudIndexSnapshot(
                nodes = nodes,
                revision = CloudIndexCodec.requireRevision(revision),
                fetchedAtEpochMs = cache.optLong("fetchedAt", 0L),
                isFromCache = true
            )
        } catch (_: Exception) {
            runCatching { Files.deleteIfExists(cacheFile.toPath()) }
            null
        }
    }

    private fun writeCache(expectedOrigin: CloudOrigin, indexJson: String, revision: String) {
        val parent = cacheFile.parentFile
        if (parent != null && !parent.exists() && !parent.mkdirs()) {
            throw CloudApiException(CloudErrorKind.NETWORK, message = "Could not update the private offline archive cache.")
        }
        val payload = JSONObject()
            .put("origin", expectedOrigin.value)
            .put("revision", CloudIndexCodec.requireRevision(revision))
            .put("fetchedAt", System.currentTimeMillis())
            .put("index", indexJson)
            .toString()
            .toByteArray(StandardCharsets.UTF_8)
        val temporary = File(cacheFile.parentFile, "${cacheFile.name}.tmp")
        temporary.writeBytes(payload)
        try {
            Files.move(
                temporary.toPath(),
                cacheFile.toPath(),
                StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING
            )
        } catch (_: Exception) {
            Files.move(temporary.toPath(), cacheFile.toPath(), StandardCopyOption.REPLACE_EXISTING)
        }
    }

    private fun recordFailure(error: Exception, loading: Boolean? = null) {
        val apiError = repositoryError(error)
        val unauthenticated = apiError.kind == CloudErrorKind.SESSION_EXPIRED ||
            apiError.kind == CloudErrorKind.SESSION_REQUIRED
        mutableState.value = mutableState.value.copy(
            session = if (unauthenticated) CloudSession() else mutableState.value.session,
            isLoading = loading ?: mutableState.value.isLoading,
            isSaving = if (apiError.kind == CloudErrorKind.REVISION_CONFLICT) false else mutableState.value.isSaving,
            isOffline = !hasNetwork() && mutableState.value.snapshot != null,
            connectivity = detectConnectivity(),
            lastError = apiError
        )
    }

    private fun repositoryError(error: Throwable): CloudRepositoryError {
        val cloudError = error as? CloudApiException
        return CloudRepositoryError(
            kind = cloudError?.kind ?: CloudErrorKind.NETWORK,
            statusCode = cloudError?.statusCode,
            message = cloudError?.message ?: "Could not complete the cloud request."
        )
    }

    private fun detectConnectivity(): CloudConnectivity {
        val manager = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return CloudConnectivity.UNKNOWN
        val network = manager.activeNetwork ?: return CloudConnectivity.UNAVAILABLE
        val capabilities = manager.getNetworkCapabilities(network) ?: return CloudConnectivity.UNAVAILABLE
        return if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        ) {
            CloudConnectivity.AVAILABLE
        } else {
            CloudConnectivity.UNAVAILABLE
        }
    }

    private fun hasNetwork(): Boolean = detectConnectivity() == CloudConnectivity.AVAILABLE

    private fun requireNodeId(id: String) {
        require(NODE_ID.matches(id)) { "Invalid Noodlebin node ID." }
    }

    private companion object {
        const val PREFERENCES_NAME = "noodlebin-cloud-settings"
        const val KEY_ORIGIN = "https_origin"
        const val CACHE_DIRECTORY = "noodlebin"
        const val CACHE_FILE_NAME = "index-cache.json"
        const val MAX_ORIGINAL_FILE_BYTES = 25L * 1024L * 1024L
        const val MAX_NOTE_CHARACTERS = 2_000_000
        const val MAX_NOTE_WRITES = 300
        const val MAX_BLOB_COMMITS = 100
        const val MAX_DELETES = 1_000
        val NODE_ID = Regex("^[a-z0-9]{8,16}$")
        val STAGING_ID = Regex("^[0-9a-f]{40}$")
        val NOTE_PATH = Regex("^notes/[a-z0-9]{8,16}\\.html$")
        val FILE_PATH = Regex("^files/[a-z0-9]{8,16}\\.[a-z0-9]{1,8}$")
    }
}
