import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../apps/api/src/index";
describe("unconfigured API fails closed", () => {
  it("exposes a health check without exposing credentials", async () => {
    const result = await request(app).get("/api/health");
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, configured: false });
  });
  it("does not expose account data without provider configuration", async () => {
    const result = await request(app).get("/api/lockers");
    expect(result.status).toBe(503);
    expect(result.body.code).toBe("NOT_CONFIGURED");
  });
  it("rejects cleanup without its dedicated secret", async () => {
    const result = await request(app).post("/api/internal/cleanup");
    expect(result.status).toBe(401);
  });
  it("rejects unapproved browser origins", async () => {
    const result = await request(app)
      .get("/api/health")
      .set("Origin", "https://untrusted.example");
    expect(result.status).toBe(403);
  });
});
