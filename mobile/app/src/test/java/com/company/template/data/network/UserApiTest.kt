package com.company.template.data.network

import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class UserApiTest {
    private lateinit var server: MockWebServer

    // A plain OkHttpClient with no auth interceptor — tests don't need Firebase
    private val testClient = OkHttpClient()

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun `getMe returns UserProfile on successful response`() =
        runTest {
            server.enqueue(
                MockResponse()
                    .setResponseCode(200)
                    .setBody("""{"data":{"uid":"u1","email":"a@b.com"}}"""),
            )

            val result =
                UserApi.getMe(
                    baseUrl = server.url("/").toString().trimEnd('/'),
                    client = testClient,
                )

            assertTrue(result.isSuccess)
            val profile = result.getOrThrow()
            assertEquals("u1", profile.uid)
            assertEquals("a@b.com", profile.email)
        }

    @Test
    fun `getMe returns failure with backend message on error response`() =
        runTest {
            server.enqueue(
                MockResponse()
                    .setResponseCode(401)
                    .setBody("""{"error":{"code":"UNAUTHENTICATED","message":"no token"}}"""),
            )

            val result =
                UserApi.getMe(
                    baseUrl = server.url("/").toString().trimEnd('/'),
                    client = testClient,
                )

            assertTrue(result.isFailure)
            assertEquals("no token", result.exceptionOrNull()?.message)
        }

    @Test
    fun `createMe posts to the me endpoint and succeeds when the record is created`() =
        runTest {
            server.enqueue(MockResponse().setResponseCode(201).setBody("""{"data":{}}"""))

            val result = UserApi.createMe(baseUrl = server.url("/").toString().trimEnd('/'), client = testClient)

            assertTrue(result.isSuccess)
            val request = server.takeRequest()
            assertEquals("POST", request.method)
            assertEquals("/api/v1/me", request.path)
            assertEquals("{}", request.body.readUtf8())
        }

    @Test
    fun `createMe sends the registration name`() =
        runTest {
            server.enqueue(MockResponse().setResponseCode(201).setBody("""{"data":{}}"""))

            UserApi.createMe(name = "Ada Lovelace", baseUrl = server.url("/").toString().trimEnd('/'), client = testClient)

            assertEquals("""{"name":"Ada Lovelace"}""", server.takeRequest().body.readUtf8())
        }

    @Test
    fun `createMe succeeds when the record already exists`() =
        runTest {
            server.enqueue(MockResponse().setResponseCode(200).setBody("""{"data":{}}"""))

            val result = UserApi.createMe(baseUrl = server.url("/").toString().trimEnd('/'), client = testClient)

            assertTrue(result.isSuccess)
        }

    @Test
    fun `createMe fails on an error response`() =
        runTest {
            server.enqueue(
                MockResponse().setResponseCode(500).setBody("""{"error":{"code":"internal_error","message":"failed to create user"}}"""),
            )

            val result = UserApi.createMe(baseUrl = server.url("/").toString().trimEnd('/'), client = testClient)

            assertTrue(result.isFailure)
        }
}
