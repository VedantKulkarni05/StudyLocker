import express from "express";
import cors from "cors";
import helmet from "helmet";
import { timingSafeEqual } from "node:crypto";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { z } from "zod";
// Use the emitted JavaScript path when Vercel compiles the shared source.
import {
  lockerSchema,
  linkSchema,
  uploadSchema,
  labelSchema,
  MAX_ACCOUNT_BYTES,
  type Locker,
  type Material,
} from "../../../packages/shared/src/index.js";
import { config, configured } from "./config.js";
import { userClient, adminClient, throwDb, rpc, ApiError } from "./db.js";
import { cleanup, removeMaterial } from "./cleanup.js";
import { uploadFitsHold, readFitsExpiry } from "./storage-tokens.js";
import type { SupabaseClient } from "@supabase/supabase-js";

const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin(origin, done) {
      if (!origin || config.origins.includes(origin)) done(null, true);
      else
        done(new ApiError(403, "ORIGIN_DENIED", "This origin is not allowed."));
    },
  }),
);
app.use(express.json({ limit: "32kb" }));
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, configured });
});

app.post("/api/internal/cleanup", async (req, res) => {
  const expected = config.cleanupSecret;
  const provided = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
  if (
    expected.length < 32 ||
    Buffer.byteLength(provided) !== Buffer.byteLength(expected) ||
    !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
  )
    throw new ApiError(401, "UNAUTHORIZED", "Invalid cleanup credentials.");
  if (!config.supabaseUrl || !config.serviceKey)
    throw new ApiError(503, "NOT_CONFIGURED", "Storage is not configured.");
  const result = await cleanup(adminClient());
  res.status(result.failed ? 503 : result.pending ? 202 : 200).json(result);
});

app.use("/api", (_req, _res, next) => {
  if (!configured)
    return next(
      new ApiError(
        503,
        "NOT_CONFIGURED",
        "StudyLocker is waiting for its Clerk and Supabase configuration.",
      ),
    );
  next();
});
if (config.clerkPublishableKey && config.clerkSecretKey)
  app.use(
    "/api",
    clerkMiddleware({
      publishableKey: config.clerkPublishableKey,
      secretKey: config.clerkSecretKey,
      authorizedParties: config.origins,
    }),
  );
app.use("/api", async (req, res, next) => {
  const auth = getAuth(req);
  if (!auth.userId)
    throw new ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
  const token = await auth.getToken();
  if (!token)
    throw new ApiError(
      401,
      "UNAUTHORIZED",
      "Your session expired. Sign in again.",
    );
  res.locals.db = userClient(token);
  await rpc(res.locals.db, "sl_check_request");
  next();
});
const db = (res: express.Response) => res.locals.db as SupabaseClient;
const id = (value: unknown) => z.uuid().parse(value);
async function activeLocker(
  client: SupabaseClient,
  lockerId: string,
): Promise<Locker> {
  const result = await client
    .from("lockers")
    .select("*")
    .eq("id", lockerId)
    .maybeSingle();
  throwDb(result.error);
  if (!result.data)
    throw new ApiError(404, "NOT_FOUND", "That locker could not be found.");
  const locker = result.data as Locker;
  if (
    locker.trashed_at ||
    Date.parse(locker.expires_at) <= Date.now() ||
    locker.cleanup_claimed_at
  )
    throw new ApiError(
      409,
      "LOCKER_EXPIRED",
      "This locker has expired or moved to Trash.",
    );
  return locker;
}
app.get("/api/lockers", async (_req, res) => {
  const client = db(res);
  const [list, usage, summary] = await Promise.all([
    client
      .from("lockers")
      .select("*")
      .order("created_at", { ascending: false }),
    rpc<number>(client, "sl_usage"),
    rpc<
      Array<{ locker_id: string; material_count: number; size_bytes: number }>
    >(client, "sl_summary"),
  ]);
  throwDb(list.error);
  const counts = new Map(summary.map((s) => [s.locker_id, s]));
  res.json({
    lockers: list.data!.map((l) => ({ ...l, ...counts.get(l.id) })),
    usageBytes: Number(usage),
    limitBytes: MAX_ACCOUNT_BYTES,
    serverTime: new Date().toISOString(),
  });
});
app.post("/api/lockers", async (req, res) => {
  const body = lockerSchema.parse(req.body);
  const item = await rpc<Locker>(db(res), "sl_locker", {
    p_action: "create",
    p_name: body.name,
    p_expiry: body.expiresAt,
  });
  res.status(201).json(item);
});
app.patch("/api/lockers/:id", async (req, res) => {
  const body = z
    .object({ name: z.string().trim().min(1).max(80) })
    .parse(req.body);
  res.json(
    await rpc(db(res), "sl_locker", {
      p_action: "rename",
      p_id: id(req.params.id),
      p_name: body.name,
    }),
  );
});
for (const action of ["extend", "restore"] as const)
  app.post(`/api/lockers/:id/${action}`, async (req, res) => {
    const body = z
      .object({ expiresAt: z.iso.datetime({ offset: true }) })
      .parse(req.body);
    res.json(
      await rpc(db(res), "sl_locker", {
        p_action: action,
        p_id: id(req.params.id),
        p_expiry: body.expiresAt,
      }),
    );
  });
app.post("/api/lockers/:id/trash", async (req, res) => {
  res.json(
    await rpc(db(res), "sl_locker", {
      p_action: "trash",
      p_id: id(req.params.id),
    }),
  );
});
app.get("/api/lockers/:id/materials", async (req, res) => {
  const locker = await activeLocker(db(res), id(req.params.id));
  const result = await db(res)
    .from("materials")
    .select("*")
    .eq("locker_id", locker.id)
    .order("created_at", { ascending: false });
  throwDb(result.error);
  res.json({
    locker,
    materials: result.data,
    serverTime: new Date().toISOString(),
  });
});
app.post("/api/lockers/:id/links", async (req, res) => {
  const body = linkSchema.parse(req.body);
  res.status(201).json(
    await rpc(db(res), "sl_material", {
      p_action: "link",
      p_locker: id(req.params.id),
      p_name: body.name,
      p_url: body.url,
      p_label: body.label,
    }),
  );
});
app.post("/api/lockers/:id/uploads", async (req, res) => {
  const body = uploadSchema.parse(req.body),
    client = db(res);
  const material = await rpc<Material>(client, "sl_material", {
    p_action: "upload",
    p_locker: id(req.params.id),
    p_name: body.name,
    p_label: body.label,
    p_size: body.size,
    p_mime: body.mimeType,
  });
  const admin = adminClient();
  const authorized = await rpc<Material>(admin, "sl_authorize_upload", {
    p_id: material.id,
    p_owner: getAuth(req).userId!,
  });
  const signed = await admin.storage
    .from("study-materials")
    .createSignedUploadUrl(authorized.storage_path!, { upsert: false });
  if (
    signed.error ||
    !signed.data ||
    !uploadFitsHold(signed.data.token, authorized.cleanup_not_before)
  ) {
    await client.rpc("sl_material", { p_action: "remove", p_id: material.id });
    throw new ApiError(
      503,
      "UPLOAD_UNAVAILABLE",
      "Storage could not accept this upload. Check your allowance and try again.",
    );
  }
  res
    .set("Cache-Control", "no-store")
    .status(201)
    .json({ material: authorized, signedUrl: signed.data.signedUrl });
});
app.post("/api/materials/:id/complete", async (req, res) => {
  res.json(
    await rpc(db(res), "sl_material", {
      p_action: "complete",
      p_id: id(req.params.id),
    }),
  );
});
app.patch("/api/materials/:id", async (req, res) => {
  const body = z
    .object({
      name: z.string().trim().min(1).max(180),
      label: labelSchema,
      url: z.url().optional(),
    })
    .parse(req.body);
  if (body.url) linkSchema.parse({ ...body, url: body.url });
  res.json(
    await rpc(db(res), "sl_material", {
      p_action: "update",
      p_id: id(req.params.id),
      p_name: body.name,
      p_label: body.label,
      p_url: body.url ?? null,
    }),
  );
});
app.delete("/api/materials/:id", async (req, res) => {
  const material = await rpc<Material>(db(res), "sl_material", {
    p_action: "remove",
    p_id: id(req.params.id),
  });
  // Never remove the object while an issued upload token could recreate it.
  const cleanupPending = !(await removeMaterial(adminClient(), material));
  res
    .status(cleanupPending ? 202 : 200)
    .json({ removed: true, cleanupPending });
});
app.get("/api/materials/:id/access", async (req, res) => {
  const client = db(res),
    result = await client
      .from("materials")
      .select("*")
      .eq("id", id(req.params.id))
      .maybeSingle();
  throwDb(result.error);
  if (!result.data)
    throw new ApiError(404, "NOT_FOUND", "That material could not be found.");
  const material = result.data as Material;
  if (material.kind !== "file")
    throw new ApiError(400, "INVALID_ACTION", "This material is a saved link.");
  const locker = await activeLocker(client, material.locker_id);
  const lifetime = Math.min(
    60,
    Math.floor((Date.parse(locker.expires_at) - Date.now()) / 1000) - 5,
  );
  if (lifetime < 1)
    throw new ApiError(409, "LOCKER_EXPIRED", "This locker has expired.");
  const signed = await adminClient()
    .storage.from("study-materials")
    .createSignedUrl(material.storage_path!, lifetime, {
      download: req.query.download === "true" ? material.name : false,
    });
  if (
    signed.error ||
    !signed.data ||
    !readFitsExpiry(signed.data.signedUrl, locker.expires_at)
  )
    throw new ApiError(
      503,
      "PREVIEW_UNAVAILABLE",
      "The file is temporarily unavailable. Please try again.",
    );
  res
    .set("Cache-Control", "no-store")
    .json({ url: signed.data.signedUrl, expiresIn: lifetime });
});
app.use((_req, _res, next) =>
  next(new ApiError(404, "NOT_FOUND", "This endpoint could not be found.")),
);
app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        code: "INVALID_INPUT",
        message: error.issues[0]?.message ?? "Check your input.",
      });
      return;
    }
    if (error instanceof ApiError) {
      if (error.status === 429) res.set("Retry-After", "60");
      res
        .status(error.status)
        .json({ code: error.code, message: error.message });
      return;
    }
    if (error instanceof SyntaxError) {
      res.status(400).json({
        code: "INVALID_JSON",
        message: "The request body is not valid JSON.",
      });
      return;
    }
    console.error(
      "API request failed",
      error instanceof Error ? error.name : "unknown",
    );
    res.status(500).json({
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
    });
  },
);
export default app;
