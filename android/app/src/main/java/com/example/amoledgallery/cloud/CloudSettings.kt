package com.example.amoledgallery.cloud

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import com.example.amoledgallery.R
import kotlinx.coroutines.launch

/** HTTPS origin and native signed-cookie session controls. */
@Composable
fun CloudSettings(repository: CloudRepository? = null) {
    val context = LocalContext.current
    val repo = remember(repository, context) {
        repository ?: CloudRepositoryProvider.get(context)
    }
    val state by repo.state.collectAsState()
    val scope = rememberCoroutineScope()
    var origin by remember(repo) { mutableStateOf(repo.configuredOrigin.orEmpty()) }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var actionError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(repo) {
        runCatching { repo.restoreSession() }
    }

    Column(
        modifier = Modifier.fillMaxWidth().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(cloudString(R.string.cloud_settings_title))
        Text(stringResource(R.string.cloud_settings_help))

        OutlinedTextField(
            value = origin,
            onValueChange = { origin = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text(stringResource(R.string.cloud_origin_label)) },
            placeholder = { Text(stringResource(R.string.cloud_origin_hint)) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri)
        )
        Button(
            onClick = {
                busy = true
                actionError = null
                scope.launch {
                    try {
                        repo.configureOrigin(origin)
                        origin = repo.configuredOrigin.orEmpty()
                        repo.restoreSession()
                    } catch (error: Exception) {
                        actionError = error.message ?: "Could not configure the cloud origin."
                    } finally {
                        busy = false
                    }
                }
            },
            enabled = !busy && origin.isNotBlank()
        ) {
            Text(stringResource(R.string.cloud_save_origin))
        }

        Text(
            when (state.connectivity) {
                CloudConnectivity.AVAILABLE -> stringResource(R.string.cloud_network_available)
                CloudConnectivity.UNAVAILABLE -> stringResource(R.string.cloud_network_unavailable)
                CloudConnectivity.UNKNOWN -> stringResource(R.string.cloud_network_unknown)
            }
        )

        if (state.session.isAuthenticated) {
            Text(stringResource(R.string.cloud_session_active))
            Button(
                onClick = {
                    busy = true
                    actionError = null
                    scope.launch {
                        try {
                            repo.signOut()
                        } finally {
                            busy = false
                        }
                    }
                },
                enabled = !busy
            ) {
                Text(stringResource(R.string.cloud_sign_out))
            }
        } else {
            Text(stringResource(R.string.cloud_session_required))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text(stringResource(R.string.cloud_password_label)) },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password)
            )
            Button(
                onClick = {
                    val secret = password.toCharArray()
                    password = ""
                    busy = true
                    actionError = null
                    scope.launch {
                        try {
                            repo.signIn(secret)
                            repo.refresh()
                        } catch (error: Exception) {
                            actionError = error.message ?: "Sign-in failed."
                        } finally {
                            secret.fill('\u0000')
                            busy = false
                        }
                    }
                },
                enabled = !busy && origin.isNotBlank() && password.isNotEmpty()
            ) {
                Text(stringResource(R.string.cloud_sign_in))
            }
        }

        if (busy || state.isLoading || state.isSaving) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CircularProgressIndicator()
                Text(stringResource(R.string.cloud_working))
            }
        }
        (actionError ?: state.lastError?.message)?.let { error ->
            Text(stringResource(R.string.cloud_error_prefix) + " " + error)
        }
        if (state.isOffline && state.snapshot != null) {
            Text(stringResource(R.string.cloud_offline_cache_notice))
        }
    }
}
