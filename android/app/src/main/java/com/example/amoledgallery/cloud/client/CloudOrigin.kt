package com.example.amoledgallery.cloud.client

import java.net.URI
import java.util.Locale

/**
 * Canonical same-origin HTTPS base URL. Paths are deliberately not configurable.
 * The trailing root slash and explicit default port are normalized away.
 */
internal data class CloudOrigin private constructor(val value: String) {
    companion object {
        fun parse(input: String): CloudOrigin {
            require(input.isNotBlank()) { "Enter an HTTPS origin." }
            require(input == input.trim()) { "The origin must not contain surrounding whitespace." }

            val uri = try {
                URI(input)
            } catch (_: Exception) {
                throw IllegalArgumentException("Enter a valid HTTPS origin.")
            }

            require(uri.scheme.equals("https", ignoreCase = true)) { "Cloud origins must use HTTPS." }
            require(uri.rawUserInfo == null) { "Credentials are not allowed in the cloud origin." }
            require(uri.rawQuery == null && uri.rawFragment == null) {
                "The cloud origin must not contain a query or fragment."
            }
            require(uri.rawPath.isNullOrEmpty() || uri.rawPath == "/") {
                "Enter an origin only, without an API path."
            }

            val host = uri.host?.takeIf { it.isNotBlank() }
                ?: throw IllegalArgumentException("The HTTPS origin must contain a valid host.")
            val port = uri.port
            require(port == -1 || port in 1..65535) { "The HTTPS origin contains an invalid port." }

            val normalizedHost = host.lowercase(Locale.ROOT)
            val authorityHost = if (normalizedHost.contains(':')) "[$normalizedHost]" else normalizedHost
            val authorityPort = if (port == -1 || port == 443) "" else ":$port"
            return CloudOrigin("https://$authorityHost$authorityPort")
        }
    }
}
