import assert from "node:assert/strict";
import { after, beforeEach, describe, test } from "node:test";
import request from "supertest";
import { prepareTestEnv, resetTestData } from "./prepare-database.js";

const database = await prepareTestEnv();
const { createApp } = await import("../app.js");
const { prisma } = await import("../config/prisma.js");
const { resetRateLimits } = await import("../middleware/rate-limit.js");

const app = createApp();
const password = "StrongPassword123!";

function setCookieHeader(response: request.Response): string {
  const header = response.headers["set-cookie"];
  assert.ok(header, "expected a Set-Cookie header");
  return Array.isArray(header) ? header.join("\n") : header;
}

describe("authentication", { concurrency: 1 }, () => {
  beforeEach(async () => {
    resetRateLimits();
    await resetTestData(database.adminUrl);
  });

  after(async () => {
    await prisma.$disconnect();
  });

  test("successful signup", async () => {
    const response = await request(app).post("/api/auth/signup").send({
      name: "  Vijay  ",
      email: "Vijay@Example.com",
      password,
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.user.name, "Vijay");
    assert.equal(response.body.user.email, "vijay@example.com");
    assert.equal(typeof response.body.user.id, "string");
    assert.deepEqual(Object.keys(response.body.user).sort(), ["email", "id", "name"]);
    assert.equal(JSON.stringify(response.body).includes("passwordHash"), false);

    const cookie = setCookieHeader(response);
    assert.match(cookie, /access_token=/);
    assert.match(cookie, /httponly/i);
    assert.match(cookie, /samesite=lax/i);
    assert.doesNotMatch(cookie, /;\s*secure/i);

    const me = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie.split(";")[0] ?? "");
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, "vijay@example.com");
  });

  test("duplicate email signup", async () => {
    const first = await request(app).post("/api/auth/signup").send({
      name: "Vijay",
      email: "Vijay@Example.com",
      password,
    });
    assert.equal(first.status, 201);

    const duplicate = await request(app).post("/api/auth/signup").send({
      name: "Someone",
      email: "vijay@example.com",
      password,
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.success, false);
    assert.equal(JSON.stringify(duplicate.body).includes("passwordHash"), false);
  });

  test("invalid email signup", async () => {
    const response = await request(app).post("/api/auth/signup").send({
      name: "Vijay",
      email: "not-an-email",
      password,
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Validation failed");
  });

  test("weak password rejection", async () => {
    const response = await request(app).post("/api/auth/signup").send({
      name: "Vijay",
      email: "vijay@example.com",
      password: "password",
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.message, "Validation failed");
    assert.ok(Array.isArray(response.body.issues));
  });

  test("successful login", async () => {
    await request(app).post("/api/auth/signup").send({
      name: "Vijay",
      email: "vijay@example.com",
      password,
    });

    const response = await request(app).post("/api/auth/login").send({
      email: "Vijay@Example.com",
      password,
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.user.email, "vijay@example.com");
    assert.equal(JSON.stringify(response.body).includes("passwordHash"), false);
    assert.match(setCookieHeader(response), /httponly/i);
  });

  test("invalid password rejection", async () => {
    await request(app).post("/api/auth/signup").send({
      name: "Vijay",
      email: "vijay@example.com",
      password,
    });

    const wrongPassword = await request(app).post("/api/auth/login").send({
      email: "vijay@example.com",
      password: "WrongPassword123!",
    });
    const unknownEmail = await request(app).post("/api/auth/login").send({
      email: "missing@example.com",
      password,
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.body.message, "Invalid email or password");
    assert.equal(unknownEmail.body.message, wrongPassword.body.message);
    assert.equal(JSON.stringify(wrongPassword.body).includes("vijay@example.com"), false);
  });

  test("logout", async () => {
    const agent = request.agent(app);
    const signup = await agent.post("/api/auth/signup").send({
      name: "Vijay",
      email: "vijay@example.com",
      password,
    });
    assert.equal(signup.status, 201);

    const logout = await agent.post("/api/auth/logout");
    assert.equal(logout.status, 200);
    assert.equal(logout.body.success, true);
    assert.match(setCookieHeader(logout), /access_token=/i);

    const me = await agent.get("/api/auth/me");
    assert.equal(me.status, 401);
  });

  test("accessing protected endpoint without authentication", async () => {
    const response = await request(app).get("/api/protected/test");
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  test("accessing protected endpoint with valid authentication", async () => {
    const agent = request.agent(app);
    const signup = await agent.post("/api/auth/signup").send({
      name: "Vijay",
      email: "vijay@example.com",
      password,
    });
    assert.equal(signup.status, 201);

    const response = await agent.get("/api/protected/test").query({
      userId: "00000000-0000-4000-8000-000000000000",
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.message, "Authenticated successfully");
    assert.equal(response.body.userId, signup.body.user.id);
  });

  test("health endpoint still responds", async () => {
    const response = await request(app).get("/api/health");
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
  });

  test("login rate limiting", async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await request(app).post("/api/auth/login").send({
        email: "vijay@example.com",
        password: "WrongPassword123!",
      });
      assert.equal(response.status, 401);
    }

    const limited = await request(app).post("/api/auth/login").send({
      email: "vijay@example.com",
      password: "WrongPassword123!",
    });
    assert.equal(limited.status, 429);
  });
});
