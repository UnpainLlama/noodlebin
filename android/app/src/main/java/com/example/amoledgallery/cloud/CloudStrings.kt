package com.example.amoledgallery.cloud

import android.content.res.Configuration
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.example.amoledgallery.ui.i18n.LanguageState

/** Reads the dedicated Android cloud resources using the app's explicit language selection. */
@Composable
internal fun cloudString(@StringRes resourceId: Int): String {
    val context = LocalContext.current
    val locale = LanguageState.locale
    val localizedContext = remember(context, locale) {
        val configuration = Configuration(context.resources.configuration).apply {
            setLocale(locale)
        }
        context.createConfigurationContext(configuration)
    }
    return localizedContext.getString(resourceId)
}
