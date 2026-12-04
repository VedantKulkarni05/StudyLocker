import { beforeAll, beforeEach, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
let db: PGlite;
async function actor(name = "alice") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [
    JSON.stringify({ sub: name, role: "authenticated" }),
  ]);
  await db.exec("set role authenticated");
}
async function admin() {
  await db.exec("reset role");
}
async function create() {
  const result = await db.query<{ id: string }>(
    "select * from public.sl_locker('create',null,'Machine Learning',now()+interval '7 days')",
  );
  return result.rows[0].id;
}
async function reserve(locker: string, size = 20971520) {
  const result = await db.query<{ id: string; storage_path: string }>(
    "select * from public.sl_material('upload',$1,null,'notes.pdf',null,null,$2,'application/pdf')",
    [locker, size],
  );
  return result.rows[0];
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema storage;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 grant usage on schema auth,storage,public to anon,authenticated,service_role;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
 alter table storage.objects enable row level security;
 grant select,insert,update,delete on storage.objects to authenticated,service_role;`);
  const directory = new URL("../supabase/migrations/", import.meta.url);
  for (const name of (await readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    const migration = await readFile(new URL(name, directory), "utf8");
    await db.exec(
      migration.replace("create extension if not exists pgcrypto;", ""),
    );
  }
}, 30000);
beforeEach(async () => {
  await admin();
  await db.exec(
    "truncate public.sl_rate_limits,public.materials,public.lockers,storage.objects cascade",
  );
  await actor();
});
afterAll(async () => {
  await db.close();
});
describe("real PostgreSQL policies and lifecycle", () => {
  it("isolates two accounts and rejects cross-account mutations", async () => {
    const locker = await create();
    await actor("bob");
    expect((await db.query("select * from public.lockers")).rows).toHaveLength(
      0,
    );
    await expect(
      db.query("select public.sl_locker('rename',$1,'Stolen')", [locker]),
    ).rejects.toThrow("NOT_FOUND");
    await expect(reserve(locker)).rejects.toThrow("NOT_FOUND");
  });
  it("forbids direct writes that bypass quota and ownership functions", async () => {
    await expect(
      db.exec(
        "insert into public.lockers(owner_id,name,expires_at) values('bob','Injected',now())",
      ),
    ).rejects.toThrow("permission denied");
    await expect(db.exec("select public.sl_cleanup_claim()")).rejects.toThrow(
      "permission denied",
    );
  });
  it("counts pending uploads toward the account quota", async () => {
    const locker = await create();
    for (let i = 0; i < 5; i++) await reserve(locker);
    await expect(reserve(locker, 1)).rejects.toThrow("STORAGE_FULL");
    const usage = await db.query<{ bytes: number }>(
      "select public.sl_usage() as bytes",
    );
    expect(Number(usage.rows[0].bytes)).toBe(104857600);
    await actor("bob");
    expect(
      Number(
        (await db.query<{ bytes: number }>("select public.sl_usage() as bytes"))
          .rows[0].bytes,
      ),
    ).toBe(0);
  });
  it("rejects unsupported file types and unsafe URLs inside the database", async () => {
    const locker = await create();
    await expect(
      db.query(
        "select public.sl_material('link',$1,null,'Bad',null,'javascript:alert(1)')",
        [locker],
      ),
    ).rejects.toThrow("INVALID_URL");
    await expect(
      db.query(
        "select public.sl_material('upload',$1,null,'bad.exe',null,null,12,'application/pdf')",
        [locker],
      ),
    ).rejects.toThrow("INVALID_FILE");
  });
  it("requires an actual object with matching upload metadata", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await expect(
      db.query("select public.sl_material('complete',null,$1)", [file.id]),
    ).rejects.toThrow("UPLOAD_MISSING");
    await admin();
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,$2)",
      [
        file.storage_path,
        JSON.stringify({ size: 13, mimetype: "application/pdf" }),
      ],
    );
    await actor();
    await expect(
      db.query("select public.sl_material('complete',null,$1)", [file.id]),
    ).rejects.toThrow("UPLOAD_MISMATCH");
    await admin();
    await db.query("update storage.objects set metadata=$1", [
      JSON.stringify({ size: 12, mimetype: "application/pdf" }),
    ]);
    await actor();
    await db.query("select public.sl_material('complete',null,$1)", [file.id]);
    expect(
      (await db.query("select * from public.materials")).rows,
    ).toHaveLength(1);
  });
  it("blocks expired materials immediately and restores only with a future expiry", async () => {
    const locker = await create();
    await db.query(
      "select public.sl_material('link',$1,null,'Notes',null,'https://example.com')",
      [locker],
    );
    await admin();
    await db.query(
      "update public.lockers set expires_at=now()-interval '1 second' where id=$1",
      [locker],
    );
    await actor();
    expect(
      (await db.query("select * from public.materials")).rows,
    ).toHaveLength(0);
    await expect(
      db.query(
        "select public.sl_locker('restore',$1,null,now()-interval '1 day')",
        [locker],
      ),
    ).rejects.toThrow("INVALID_EXPIRY");
    await db.query(
      "select public.sl_locker('restore',$1,null,now()+interval '1 day')",
      [locker],
    );
    expect(
      (await db.query("select * from public.materials")).rows,
    ).toHaveLength(1);
  });
  it("does not reset the recovery clock when a trashed locker is trashed again", async () => {
    const locker = await create();
    await db.query("select public.sl_locker('trash',$1)", [locker]);
    await expect(
      db.query("select public.sl_locker('trash',$1)", [locker]),
    ).rejects.toThrow("LOCKER_EXPIRED");
  });
  it("prevents restore after a cleanup claim and retains records while objects remain", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await admin();
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,'{}')",
      [file.storage_path],
    );
    await db.query(
      "update public.lockers set expires_at=now()-interval '49 hours' where id=$1",
      [locker],
    );
    await db.exec("set role service_role");
    await db.exec("select public.sl_cleanup_claim()");
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_cleanup_finish($1) as ok",
          [locker],
        )
      ).rows[0].ok,
    ).toBe(false);
    await actor();
    await expect(
      db.query(
        "select public.sl_locker('restore',$1,null,now()+interval '1 day')",
        [locker],
      ),
    ).rejects.toThrow("CLEANUP_STARTED");
    await admin();
    await db.exec("delete from storage.objects");
    await db.query(
      "update public.materials set cleanup_not_before=now()-interval '1 second' where id=$1",
      [file.id],
    );
    await db.exec("set role service_role");
    await db.query("select public.sl_cleanup_batch_finish($1,$2::uuid[])", [
      locker,
      [file.id],
    ]);
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_cleanup_finish($1) as ok",
          [locker],
        )
      ).rows[0].ok,
    ).toBe(true);
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_cleanup_finish($1) as ok",
          [locker],
        )
      ).rows[0].ok,
    ).toBe(false);
  });
  it("keeps deletion tombstones until signed upload tokens have expired", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await db.query("select public.sl_material('remove',null,$1)", [file.id]);
    await admin();
    await db.exec("set role service_role");
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_material_cleanup_finish($1) as ok",
          [file.id],
        )
      ).rows[0].ok,
    ).toBe(false);
    await admin();
    await db.query(
      "update public.materials set cleanup_not_before=now()-interval '1 second' where id=$1",
      [file.id],
    );
    await db.exec("set role service_role");
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_material_cleanup_finish($1) as ok",
          [file.id],
        )
      ).rows[0].ok,
    ).toBe(true);
  });
  it("applies storage policies to another account and to non-reserved paths", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await expect(
      db.query(
        "insert into storage.objects(bucket_id,name,metadata) values('study-materials','arbitrary.pdf','{}')",
      ),
    ).rejects.toThrow("row-level security");
    // Direct Storage upload/signing is denied even for the owning user.
    await expect(
      db.query(
        "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,'{}')",
        [file.storage_path],
      ),
    ).rejects.toThrow("row-level security");
    await admin();
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,'{}')",
      [file.storage_path],
    );
    await actor("bob");
    expect((await db.query("select * from storage.objects")).rows).toHaveLength(
      0,
    );
    await expect(
      db.query(
        "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,'{}')",
        [file.storage_path],
      ),
    ).rejects.toThrow("row-level security");
  });
});

describe("security audit regressions", () => {
  it("reserves the bucket maximum even when a caller declares one byte", async () => {
    const locker = await create();
    for (let n = 0; n < 5; n++) await reserve(locker, 1);
    expect(
      Number(
        (await db.query<{ bytes: number }>("select public.sl_usage() as bytes"))
          .rows[0].bytes,
      ),
    ).toBe(104857600);
    await expect(reserve(locker, 1)).rejects.toThrow("STORAGE_FULL");
  });
  it("releases excess reservation only after verified immutable object metadata", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await admin();
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,$2)",
      [
        file.storage_path,
        JSON.stringify({ size: 12, mimetype: "application/pdf" }),
      ],
    );
    await actor();
    await db.query("select public.sl_material('complete',null,$1)", [file.id]);
    expect(
      Number(
        (await db.query<{ bytes: number }>("select public.sl_usage() as bytes"))
          .rows[0].bytes,
      ),
    ).toBe(12);
    await db.query("select public.sl_material('remove',null,$1)", [file.id]);
    // The object must remain present until the token deadline, so its token cannot recreate it.
    await admin();
    await db.exec("set role service_role");
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_material_cleanup_finish($1) as ok",
          [file.id],
        )
      ).rows[0].ok,
    ).toBe(false);
  });
  it("does not accept missing metadata fields as a verified upload", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await admin();
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,'{}')",
      [file.storage_path],
    );
    await actor();
    await expect(
      db.query("select public.sl_material('complete',null,$1)", [file.id]),
    ).rejects.toThrow("UPLOAD_MISMATCH");
  });
  it("blocks direct owner Storage reads and signing and all privileged upload grants", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await admin();
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata) values('study-materials',$1,$2)",
      [
        file.storage_path,
        JSON.stringify({ size: 12, mimetype: "application/pdf" }),
      ],
    );
    await actor();
    await db.query("select public.sl_material('complete',null,$1)", [file.id]);
    expect((await db.query("select * from storage.objects")).rows).toHaveLength(
      0,
    );
    await expect(
      db.query("select public.sl_authorize_upload($1,'alice')", [file.id]),
    ).rejects.toThrow("permission denied");
    await expect(
      db.query("select public.sl_cleanup_batch($1)", [locker]),
    ).rejects.toThrow("permission denied");
  });
  it("binds one-time token issuance to the verified owner and a fresh deadline", async () => {
    const locker = await create(),
      file = await reserve(locker, 12);
    await admin();
    await db.query(
      "update public.materials set created_at=now()-interval '10 hours' where id=$1",
      [file.id],
    );
    await db.exec("set role service_role");
    await expect(
      db.query("select public.sl_authorize_upload($1,'bob')", [file.id]),
    ).rejects.toThrow("NOT_FOUND");
    const issued = (
      await db.query<{ cleanup_not_before: string }>(
        "select * from public.sl_authorize_upload($1,'alice')",
        [file.id],
      )
    ).rows[0];
    expect(new Date(issued.cleanup_not_before).getTime()).toBeGreaterThan(
      Date.now() + 2 * 3600000,
    );
    await expect(
      db.query("select public.sl_authorize_upload($1,'alice')", [file.id]),
    ).rejects.toThrow("INVALID_ACTION");
    await actor();
    await db.query("select public.sl_material('remove',null,$1)", [file.id]);
    await admin();
    await db.exec("set role service_role");
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_material_cleanup_finish($1) as ok",
          [file.id],
        )
      ).rows[0].ok,
    ).toBe(false);
    expect(
      (await db.query("select * from public.sl_cleanup_queue()")).rows,
    ).toHaveLength(0);
  });
  it("throttles creation inside the database, independently for each account", async () => {
    const locker = await create();
    for (let n = 0; n < 60; n++)
      await db.query(
        "select public.sl_material('link',$1,null,'Notes',null,'https://example.com')",
        [locker],
      );
    await expect(
      db.query(
        "select public.sl_material('link',$1,null,'Notes',null,'https://example.com')",
        [locker],
      ),
    ).rejects.toThrow("RATE_LIMITED");
    await expect(
      db.query(
        "select public.sl_take_rate_slot('alice','create_material',9999)",
      ),
    ).rejects.toThrow("permission denied");
    await actor("bob");
    const other = await create();
    await db.query(
      "select public.sl_material('link',$1,null,'Notes',null,'https://example.com')",
      [other],
    );
    await actor();
    for (let n = 0; n < 120; n++)
      await db.exec("select public.sl_check_request()");
    await expect(db.exec("select public.sl_check_request()")).rejects.toThrow(
      "RATE_LIMITED",
    );
    await admin();
    await db.exec(
      "update public.sl_rate_limits set window_start=now()-interval '2 minutes'",
    );
    await actor();
    await db.exec("select public.sl_check_request()");
  });
  it("caps lockers and material counts including Trash and zero-byte links", async () => {
    const locker = await create();
    await admin();
    await db.exec(
      "insert into public.lockers(owner_id,name,expires_at,trashed_at) select 'alice','Old',now()+interval '1 day',now() from generate_series(1,49)",
    );
    await actor();
    await expect(create()).rejects.toThrow("LOCKER_LIMIT");
    await admin();
    await db.query(
      "insert into public.materials(locker_id,kind,name,url) select $1,'link','Notes','https://example.com' from generate_series(1,200)",
      [locker],
    );
    await actor();
    await expect(
      db.query(
        "select public.sl_material('link',$1,null,'Extra',null,'https://example.com')",
        [locker],
      ),
    ).rejects.toThrow("LOCKER_MATERIAL_LIMIT");
    await admin();
    await db.exec(
      "insert into public.materials(locker_id,kind,name,url) select (select id from public.lockers where id<>'" +
        locker +
        "' limit 1),'link','Notes','https://example.com' from generate_series(1,300)",
    );
    await actor();
    await expect(
      db.query(
        "select public.sl_material('link',$1,null,'Extra',null,'https://example.com')",
        [locker],
      ),
    ).rejects.toThrow("MATERIAL_LIMIT");
  });
});

describe("real cleanup batch advancement", () => {
  it("advances through capped pages and refuses finalization until all objects and rows are removed", async () => {
    const locker = await create();
    await admin();
    await db.query(
      "update public.lockers set expires_at=now()-interval '49 hours',cleanup_claimed_at=now() where id=$1",
      [locker],
    );
    await db.query(
      "insert into public.materials(locker_id,kind,name,url) select $1,'link','Legacy note','https://example.com' from generate_series(1,73)",
      [locker],
    );
    await db.exec("set role service_role");
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_cleanup_finish($1) as ok",
          [locker],
        )
      ).rows[0].ok,
    ).toBe(false);
    let removed = 0;
    while (true) {
      // Model a response cap smaller than the SQL batch size.
      const batch = await db.query<{ id: string }>(
        "select * from public.sl_cleanup_batch($1) limit 7",
        [locker],
      );
      if (!batch.rows.length) break;
      const result = await db.query<{ count: number }>(
        "select public.sl_cleanup_batch_finish($1,$2::uuid[]) as count",
        [locker, batch.rows.map((row) => row.id)],
      );
      removed += result.rows[0].count;
    }
    expect(removed).toBe(73);
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.sl_cleanup_finish($1) as ok",
          [locker],
        )
      ).rows[0].ok,
    ).toBe(true);
  });
});
