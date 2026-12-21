package com.example.amoledgallery.cloud.client

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal data class StoredCloudCookie(
    val value: String,
    val expiresAtEpochMs: Long
)

/**
 * Stores the opaque nb_pw value only as AES-GCM ciphertext under noBackupFilesDir.
 * The origin is encrypted alongside the cookie so a credential can never be replayed to a
 * different configured host. No plaintext preference/database copy is created.
 */
internal class SecureCookieStore(context: Context) {
    private val file = File(context.applicationContext.noBackupFilesDir, FILE_NAME)
    private val tempFile = File(context.applicationContext.noBackupFilesDir, "$FILE_NAME.tmp")

    @Synchronized
    fun read(origin: String): StoredCloudCookie? {
        if (!file.isFile) return null
        return try {
            val encrypted = file.readBytes()
            require(encrypted.size > MAGIC.size + GCM_IV_BYTES + GCM_TAG_BYTES)
            require(encrypted.copyOfRange(0, MAGIC.size).contentEquals(MAGIC))

            val iv = encrypted.copyOfRange(MAGIC.size, MAGIC.size + GCM_IV_BYTES)
            val ciphertext = encrypted.copyOfRange(MAGIC.size + GCM_IV_BYTES, encrypted.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
            cipher.updateAAD(AAD)
            val plaintext = cipher.doFinal(ciphertext)
            val payload = JSONObject(String(plaintext, StandardCharsets.UTF_8))

            val storedOrigin = payload.getString("origin")
            val cookie = payload.getString("cookie")
            val expiresAt = payload.getLong("expiresAt")
            if (storedOrigin != origin || expiresAt <= System.currentTimeMillis() || !isSafeCookie(cookie)) {
                clear()
                null
            } else {
                StoredCloudCookie(cookie, expiresAt)
            }
        } catch (_: Exception) {
            clear()
            null
        }
    }

    @Synchronized
    fun write(origin: String, cookie: String, expiresAtEpochMs: Long) {
        require(origin.startsWith("https://"))
        require(isSafeCookie(cookie))
        require(expiresAtEpochMs > System.currentTimeMillis())

        val payload = JSONObject()
            .put("origin", origin)
            .put("cookie", cookie)
            .put("expiresAt", expiresAtEpochMs)
            .toString()
            .toByteArray(StandardCharsets.UTF_8)

        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        cipher.updateAAD(AAD)
        val ciphertext = cipher.doFinal(payload)
        val iv = cipher.iv
        require(iv.size == GCM_IV_BYTES)

        val output = ByteArrayOutputStream(MAGIC.size + iv.size + ciphertext.size)
        output.write(MAGIC)
        output.write(iv)
        output.write(ciphertext)

        file.parentFile?.let { parent ->
            if (!parent.exists() && !parent.mkdirs()) throw IOException("Unable to create private session storage.")
        }
        tempFile.writeBytes(output.toByteArray())
        try {
            Files.move(
                tempFile.toPath(),
                file.toPath(),
                StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING
            )
        } catch (_: Exception) {
            Files.move(tempFile.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING)
        }
    }

    @Synchronized
    fun clear() {
        runCatching { Files.deleteIfExists(file.toPath()) }
        runCatching { Files.deleteIfExists(tempFile.toPath()) }
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEY_STORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .setKeySize(256)
                .build()
        )
        return generator.generateKey()
    }

    private fun isSafeCookie(value: String): Boolean =
        value.isNotBlank() && value.none { it <= ' ' || it == ';' || it == ',' || it == '"' || it == '\\' }

    private companion object {
        const val FILE_NAME = "noodlebin-session.bin"
        const val ANDROID_KEY_STORE = "AndroidKeyStore"
        const val KEY_ALIAS = "noodlebin.nb_pw.aes_gcm.v1"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val GCM_IV_BYTES = 12
        const val GCM_TAG_BITS = 128
        const val GCM_TAG_BYTES = GCM_TAG_BITS / 8
        val MAGIC = byteArrayOf(0x4e, 0x42, 0x53, 0x31) // NBS1
        val AAD = "noodlebin-android-session-v1".toByteArray(StandardCharsets.UTF_8)
    }
}
