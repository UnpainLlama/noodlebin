package com.example.amoledgallery.cloud

import android.text.Html
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.example.amoledgallery.R
import kotlinx.coroutines.launch

/**
 * Native note list/editor. Note HTML stays in the API's private object store; the edit field keeps
 * the source intact and the preview renders it as text, never through WebView or JavaScript.
 */
@Composable
fun CloudNotesScreen(repository: CloudRepository? = null) {
    val context = LocalContext.current
    val repo = remember(repository, context) {
        repository ?: CloudRepositoryProvider.get(context)
    }
    val state by repo.state.collectAsState()
    val scope = rememberCoroutineScope()
    var selectedNoteId by remember { mutableStateOf<String?>(null) }
    var noteHtml by remember { mutableStateOf("") }
    var isLoadingNote by remember { mutableStateOf(false) }
    var noteError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(repo) {
        runCatching { repo.restoreSession() }
    }
    LaunchedEffect(state.session.isAuthenticated) {
        if (state.session.isAuthenticated) runCatching { repo.refresh() }
    }
    LaunchedEffect(selectedNoteId, state.session.isAuthenticated) {
        val id = selectedNoteId
        if (id != null && state.session.isAuthenticated) {
            isLoadingNote = true
            noteError = null
            noteHtml = ""
            try {
                noteHtml = repo.loadNote(id)
            } catch (error: Exception) {
                noteError = error.message ?: "Could not load this note."
            } finally {
                isLoadingNote = false
            }
        }
    }

    val notes = state.nodes.filter {
        it.kind == CloudNodeKind.NOTE && it.deletedAt == null
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(cloudString(R.string.cloud_notes_title))
            if (state.session.isAuthenticated) {
                TextButton(
                    onClick = { scope.launch { runCatching { repo.refresh() } } },
                    enabled = !state.isLoading
                ) {
                    Text(stringResource(R.string.cloud_refresh))
                }
            }
        }

        if (state.snapshot?.isFromCache == true || state.isOffline) {
            Text(stringResource(R.string.cloud_notes_offline))
        }

        val selected = selectedNoteId
        if (selected == null) {
            if (!state.session.isAuthenticated) {
                Text(stringResource(R.string.cloud_notes_sign_in))
            }
            if (notes.isEmpty()) {
                Text(stringResource(R.string.cloud_notes_empty))
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    items(notes, key = { it.id }) { note ->
                        TextButton(
                            onClick = {
                                selectedNoteId = note.id
                                noteHtml = ""
                                noteError = null
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.fillMaxWidth()) {
                                Text(note.title)
                                if (note.updatedAt != null) Text(note.updatedAt)
                            }
                        }
                    }
                }
            }
        } else {
            TextButton(onClick = { selectedNoteId = null; noteError = null }) {
                Text(stringResource(R.string.cloud_back_to_notes))
            }
            Text(notes.firstOrNull { it.id == selected }?.title ?: selected)
            if (isLoadingNote) {
                Text(stringResource(R.string.cloud_note_loading))
            } else {
                OutlinedTextField(
                    value = noteHtml,
                    onValueChange = { noteHtml = it },
                    modifier = Modifier.fillMaxWidth().weight(1f, fill = true),
                    label = { Text(stringResource(R.string.cloud_note_html_label)) },
                    minLines = 8
                )
                Text(stringResource(R.string.cloud_note_preview_label))
                val preview = runCatching {
                    Html.fromHtml(noteHtml, Html.FROM_HTML_MODE_COMPACT).toString().take(6000)
                }.getOrDefault(noteHtml.take(6000))
                Text(preview)
                Button(
                    onClick = {
                        val id = selectedNoteId ?: return@Button
                        scope.launch {
                            noteError = null
                            try {
                                repo.saveNote(id, noteHtml)
                            } catch (error: Exception) {
                                noteError = error.message ?: "Could not save this note."
                            }
                        }
                    },
                    enabled = state.session.isAuthenticated && !state.isSaving && !isLoadingNote
                ) {
                    Text(stringResource(R.string.cloud_save_note))
                }
            }
            state.conflict?.let { conflict ->
                Text(stringResource(R.string.cloud_conflict_title))
                Text(stringResource(R.string.cloud_conflict_body))
                Text(stringResource(R.string.cloud_draft_retained))
                conflict.serverNoteHtml?.let { serverHtml ->
                    Text(stringResource(R.string.cloud_server_version))
                    Text(
                        runCatching {
                            Html.fromHtml(serverHtml, Html.FROM_HTML_MODE_COMPACT).toString().take(3000)
                        }.getOrDefault(serverHtml.take(3000))
                    )
                }
                TextButton(onClick = { repo.clearConflict() }) {
                    Text(stringResource(R.string.cloud_dismiss_conflict))
                }
            }
            noteError?.let { Text(it) }
        }

        state.lastError?.let { Text(it.message) }
    }
}
