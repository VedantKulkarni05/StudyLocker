import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
const mocks = vi.hoisted(() => ({
  userRpc: vi.fn(),
  adminRpc: vi.fn(),
  signedUpload: vi.fn(),
  signedRead: vi.fn(),
  from: vi.fn(),
  worker: vi.fn(),
}));
vi.mock("../apps/api/src/config", () => ({
  configured: true,
  config: {
    clerkPublishableKey: "public-fixture",
    clerkSecretKey: "server-fixture",
    supabaseUrl: "https://example.supabase.co",
    serviceKey: "server-fixture",
    cleanupSecret: "x".repeat(32),
    origins: ["http://localhost:5173"],
  },
}));
vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) =>
    next(),
  getAuth: (req: { headers: { authorization?: string } }) => ({
    userId: req.headers.authorization === "Bearer fixture" ? "alice" : null,
    getToken: async () => "fixture",
  }),
}));
vi.mock("../apps/api/src/db", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  userClient: () => ({
    rpc: mocks.userRpc,
    from: mocks.from,
    storage: {
      from: () => {
        throw new Error("User must not sign Storage URLs");
      },
    },
  }),
  adminClient: () => ({
    rpc: mocks.adminRpc,
    storage: {
      from: () => ({
        createSignedUploadUrl: mocks.signedUpload,
        createSignedUrl: mocks.signedRead,
      }),
    },
  }),
}));
vi.mock("../apps/api/src/cleanup", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  cleanup: mocks.worker,
}));
import app from "../apps/api/src/index";
const id = "00000000-0000-4000-8000-000000000001";
const material = {
  id,
  locker_id: id,
  kind: "file",
  name: "notes.pdf",
  storage_path: "alice/locker/file.pdf",
  cleanup_not_before: new Date(Date.now() + 3 * 3600000).toISOString(),
};
let expiry: number;
beforeEach(() => {
  vi.clearAllMocks();
  expiry = Date.now() + 3600000;
  mocks.userRpc.mockImplementation(async (name) => ({
    data: name === "sl_material" ? material : null,
    error: null,
  }));
  mocks.adminRpc.mockResolvedValue({ data: material, error: null });
  mocks.signedUpload.mockResolvedValue({
    data: {
      signedUrl: "https://storage.example/upload",
      token: `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 7200 })).toString("base64url")}.signature`,
    },
    error: null,
  });
  mocks.signedRead.mockImplementation(async (_path, seconds) => ({
    data: {
      signedUrl: `https://storage.example/read?token=header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds })).toString("base64url")}.signature`,
    },
    error: null,
  }));
  mocks.from.mockImplementation((table) => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data:
            table === "materials"
              ? material
              : {
                  id,
                  owner_id: "alice",
                  expires_at: new Date(expiry).toISOString(),
                  trashed_at: null,
                  cleanup_claimed_at: null,
                },
          error: null,
        }),
      }),
    }),
  }));
});
describe("authenticated signing boundaries", () => {
  it("binds one-time upload issuance to the session owner and forbids overwrites", async () => {
    const result = await request(app)
      .post(`/api/lockers/${id}/uploads`)
      .set("Authorization", "Bearer fixture")
      .send({
        name: "notes.pdf",
        size: 12,
        mimeType: "application/pdf",
        owner_id: "bob",
      });
    expect(result.status).toBe(201);
    expect(mocks.adminRpc).toHaveBeenCalledWith("sl_authorize_upload", {
      p_id: id,
      p_owner: "alice",
    });
    expect(mocks.signedUpload).toHaveBeenCalledWith(material.storage_path, {
      upsert: false,
    });
    expect(result.headers["cache-control"]).toBe("no-store");
  });
  it("clamps privileged read signing to the locker deadline", async () => {
    expiry = Date.now() + 30000;
    const result = await request(app)
      .get(`/api/materials/${id}/access`)
      .set("Authorization", "Bearer fixture");
    expect(result.status).toBe(200);
    const seconds = mocks.signedRead.mock.calls[0][1];
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(25);
  });
  it("does not sign inaccessible or expired material", async () => {
    expiry = Date.now() - 1;
    expect(
      (
        await request(app)
          .get(`/api/materials/${id}/access`)
          .set("Authorization", "Bearer fixture")
      ).status,
    ).toBe(409);
    expect(mocks.signedRead).not.toHaveBeenCalled();
  });
  it("denies unsigned requests before reaching Storage", async () => {
    expect((await request(app).get(`/api/materials/${id}/access`)).status).toBe(
      401,
    );
    expect(mocks.signedRead).not.toHaveBeenCalled();
  });
  it("enforces distributed request throttling with a retry hint", async () => {
    mocks.userRpc.mockResolvedValue({
      data: null,
      error: { message: "RATE_LIMITED" },
    });
    const result = await request(app)
      .get("/api/lockers")
      .set("Authorization", "Bearer fixture");
    expect(result.status).toBe(429);
    expect(result.headers["retry-after"]).toBe("60");
    expect(mocks.signedRead).not.toHaveBeenCalled();
  });
  it("reports remaining cleanup work with HTTP 202", async () => {
    mocks.worker.mockResolvedValue({
      lockersRemoved: 0,
      materialsRemoved: 1000,
      failed: 0,
      pending: 1,
    });
    const result = await request(app)
      .post("/api/internal/cleanup")
      .set("Authorization", `Bearer ${"x".repeat(32)}`);
    expect(result.status).toBe(202);
    expect(result.body.pending).toBe(1);
  });
});
