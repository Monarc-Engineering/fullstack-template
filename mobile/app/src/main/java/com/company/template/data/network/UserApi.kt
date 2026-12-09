package com.company.template.data.network

import com.company.template.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

@Serializable
data class UserProfile(
    val uid: String,
    val email: String? = null,
    val displayName: String? = null,
)

@Serializable
private data class CreateMeRequest(
    val name: String? = null,
)

object UserApi {
    private val json =
        Json {
            ignoreUnknownKeys = true
            explicitNulls = false
        }
    private val jsonMediaType = "application/json".toMediaType()

    /**
     * Creates the signed-in user's record in the backend if it doesn't exist
     * (POST /api/v1/me); an existing record is left untouched, so this is safe
     * after every sign-in. [name] is used only when the ID token carries none
     * (right after registration). Runs on [Dispatchers.IO].
     */
    suspend fun createMe(
        name: String? = null,
        baseUrl: String = BuildConfig.BACKEND_URL,
        client: OkHttpClient = ApiClient.httpClient,
    ): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val body = json.encodeToString(CreateMeRequest(name?.takeIf { it.isNotBlank() }))
                val request =
                    Request
                        .Builder()
                        .url("$baseUrl/api/v1/me")
                        .post(body.toRequestBody(jsonMediaType))
                        .build()

                client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) {
                        error("create user failed: HTTP ${response.code}")
                    }
                }
            }
        }

    suspend fun getMe(
        baseUrl: String = BuildConfig.BACKEND_URL,
        client: OkHttpClient = ApiClient.httpClient,
    ): Result<UserProfile> =
        runCatching {
            val request =
                Request
                    .Builder()
                    .url("$baseUrl/api/v1/me")
                    .get()
                    .build()

            client.newCall(request).execute().use { response ->
                val body = response.body?.string() ?: error("empty body")
                if (!response.isSuccessful) {
                    val err = json.decodeFromString<ApiErrorResponse>(body)
                    error(err.error.message)
                }
                json.decodeFromString<ApiResponse<UserProfile>>(body).data
            }
        }
}
