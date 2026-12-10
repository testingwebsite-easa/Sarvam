package com.easa.sarvam27.scanner

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

data class PassRecord(
    val registrationCode: String,
    val studentName: String,
    val collegeName: String,
    val department: String,
    val yearOfStudy: String,
    val eventTitle: String,
    val teamName: String?,
    val teamCount: Int,
    val paymentStatus: String,
    val paymentMethod: String?,
    val paymentReference: String?,
    val checkedInAt: String?,
    val checkedInBy: String?,
    val isOfflineDecode: Boolean = false
)

sealed class ApiOutcome<out T> {
    data class Success<T>(val data: T) : ApiOutcome<T>()
    data class Failure(val message: String) : ApiOutcome<Nothing>()
}

class InMemoryCookieJar : CookieJar {
    private val store = ConcurrentHashMap<String, MutableList<Cookie>>()

    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val list = store.getOrPut(url.host) { mutableListOf() }
        for (cookie in cookies) {
            list.removeAll { it.name == cookie.name }
            list.add(cookie)
        }
    }

    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val now = System.currentTimeMillis()
        val list = store[url.host] ?: return emptyList()
        return list.filter { it.expiresAt >= now }
    }

    fun getCookieValue(host: String, name: String): String? {
        return store[host]?.firstOrNull { it.name == name }?.value
    }

    fun clear() {
        store.clear()
    }
}

object SarvamApiClient {
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val cookieJar = InMemoryCookieJar()
    private var csrfToken: String = ""

    private val client = OkHttpClient.Builder()
        .cookieJar(cookieJar)
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    fun normalizeBaseUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim().trimEnd('/')
        return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            trimmed
        } else {
            "http://$trimmed"
        }
    }

    fun parseQrPayload(rawQr: String): PassRecord? {
        val trimmed = rawQr.trim()
        if (trimmed.startsWith("{")) {
            try {
                val json = JSONObject(trimmed)
                val code = json.optString("code", "").trim().uppercase()
                if (code.startsWith("SRV27-")) {
                    return PassRecord(
                        registrationCode = code,
                        studentName = json.optString("name", "Participant"),
                        collegeName = json.optString("college", "Institution"),
                        department = "",
                        yearOfStudy = "",
                        eventTitle = json.optString("event", "Event"),
                        teamName = null,
                        teamCount = 1,
                        paymentStatus = json.optString("payment", "Offline QR Preview"),
                        paymentMethod = null,
                        paymentReference = null,
                        checkedInAt = null,
                        checkedInBy = null,
                        isOfflineDecode = true
                    )
                }
            } catch (_: Exception) {
            }
        }

        val regex = Regex("SRV27-[A-Z0-9-]{4,24}")
        val match = regex.find(trimmed.uppercase())?.value ?: return null
        return PassRecord(
            registrationCode = match,
            studentName = "Pass Code Detected",
            collegeName = "Connect to server for full profile",
            department = "",
            yearOfStudy = "",
            eventTitle = "SARVAM 2027",
            teamName = null,
            teamCount = 1,
            paymentStatus = "Offline Code Only",
            paymentMethod = null,
            paymentReference = null,
            checkedInAt = null,
            checkedInBy = null,
            isOfflineDecode = true
        )
    }

    suspend fun login(baseUrl: String, username: String, password: String): ApiOutcome<String> =
        withContext(Dispatchers.IO) {
            try {
                val cleanBase = normalizeBaseUrl(baseUrl)
                val bodyJson = JSONObject().apply {
                    put("username", username.trim())
                    put("password", password)
                }
                val req = Request.Builder()
                    .url("$cleanBase/api/admin/login")
                    .post(bodyJson.toString().toRequestBody(jsonMediaType))
                    .header("Content-Type", "application/json")
                    .header("X-Requested-With", "sarvam-android-scanner")
                    .build()

                client.newCall(req).execute().use { resp ->
                    val text = resp.body?.string().orEmpty()
                    val json = runCatching { JSONObject(text) }.getOrNull()
                    if (!resp.isSuccessful || json?.optBoolean("ok") != true) {
                        val msg = json?.optString("message")?.ifBlank { null }
                            ?: "Login failed (HTTP ${resp.code})"
                        return@withContext ApiOutcome.Failure(msg)
                    }
                    csrfToken = json.optString("csrfToken", "")
                    if (csrfToken.isBlank()) {
                        val host = resp.request.url.host
                        csrfToken = cookieJar.getCookieValue(host, "sarvam_csrf").orEmpty()
                    }
                    val user = json.optJSONObject("user")?.optString("username") ?: username
                    ApiOutcome.Success(user)
                }
            } catch (e: Exception) {
                ApiOutcome.Failure(e.localizedMessage ?: "Network connection failed.")
            }
        }

    suspend fun verifyPass(baseUrl: String, code: String): ApiOutcome<PassRecord> =
        withContext(Dispatchers.IO) {
            try {
                val cleanBase = normalizeBaseUrl(baseUrl)
                val encoded = URLEncoder.encode(code.trim().uppercase(), "UTF-8")
                val req = Request.Builder()
                    .url("$cleanBase/api/admin/passes/verify/$encoded")
                    .get()
                    .header("X-Requested-With", "sarvam-android-scanner")
                    .build()

                client.newCall(req).execute().use { resp ->
                    val text = resp.body?.string().orEmpty()
                    val json = runCatching { JSONObject(text) }.getOrNull()
                    if (!resp.isSuccessful || json?.optBoolean("ok") != true) {
                        val msg = json?.optString("message")?.ifBlank { null }
                            ?: "Verification failed (HTTP ${resp.code})"
                        return@withContext ApiOutcome.Failure(msg)
                    }
                    val reg = json.getJSONObject("registration")
                    ApiOutcome.Success(mapRegistration(reg))
                }
            } catch (e: Exception) {
                ApiOutcome.Failure(e.localizedMessage ?: "Unable to reach server.")
            }
        }

    suspend fun checkInPass(baseUrl: String, registrationCode: String): ApiOutcome<Pair<Boolean, PassRecord>> =
        withContext(Dispatchers.IO) {
            try {
                val cleanBase = normalizeBaseUrl(baseUrl)
                val bodyJson = JSONObject().apply {
                    put("registrationCode", registrationCode.trim().uppercase())
                }
                val builder = Request.Builder()
                    .url("$cleanBase/api/admin/passes/check-in")
                    .post(bodyJson.toString().toRequestBody(jsonMediaType))
                    .header("Content-Type", "application/json")
                    .header("X-Requested-With", "sarvam-android-scanner")

                if (csrfToken.isNotBlank()) {
                    builder.header("X-CSRF-Token", csrfToken)
                }

                client.newCall(builder.build()).execute().use { resp ->
                    val text = resp.body?.string().orEmpty()
                    val json = runCatching { JSONObject(text) }.getOrNull()
                    if (!resp.isSuccessful || json?.optBoolean("ok") != true) {
                        val msg = json?.optString("message")?.ifBlank { null }
                            ?: "Check-in failed (HTTP ${resp.code})"
                        return@withContext ApiOutcome.Failure(msg)
                    }
                    val already = json.optBoolean("alreadyCheckedIn", false)
                    val reg = mapRegistration(json.getJSONObject("registration"))
                    ApiOutcome.Success(Pair(already, reg))
                }
            } catch (e: Exception) {
                ApiOutcome.Failure(e.localizedMessage ?: "Check-in network error.")
            }
        }

    fun logout() {
        csrfToken = ""
        cookieJar.clear()
    }

    private fun mapRegistration(reg: JSONObject): PassRecord {
        val members = reg.optJSONArray("teamMembers")
        val memberCount = 1 + (members?.length() ?: 0)
        return PassRecord(
            registrationCode = reg.optString("registrationCode"),
            studentName = reg.optString("studentName"),
            collegeName = reg.optString("collegeName"),
            department = reg.optString("department"),
            yearOfStudy = reg.optString("yearOfStudy"),
            eventTitle = reg.optString("eventTitle"),
            teamName = reg.optString("teamName").takeIf { it.isNotBlank() && it != "null" },
            teamCount = memberCount,
            paymentStatus = reg.optString("paymentStatus"),
            paymentMethod = reg.optString("paymentMethod").takeIf { it.isNotBlank() && it != "null" },
            paymentReference = reg.optString("paymentReference").takeIf { it.isNotBlank() && it != "null" },
            checkedInAt = reg.optString("checkedInAt").takeIf { it.isNotBlank() && it != "null" },
            checkedInBy = reg.optString("checkedInBy").takeIf { it.isNotBlank() && it != "null" },
            isOfflineDecode = false
        )
    }
}
