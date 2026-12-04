import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Material } from "@studylocker/shared";
import { cleanup, removeMaterial } from "../apps/api/src/cleanup";

function fixture(count = 1, cap = 50) {
  const rows = new Map(
    Array.from({ length: count }, (_, n) => {
      const item = {
        id: String(n),
        storage_path: n % 3 === 0 ? null : `owner/locker/${n}.pdf`,
        cleanup_not_before: new Date(0).toISOString(),
      } as Material;
      return [item.id, item] as const;
    }),
  );
  const objects = new Set(
    Array.from(rows.values()).flatMap((item) =>
      item.storage_path ? [item.storage_path] : [],
    ),
  );
  let locker = true;
  const remove = vi.fn(async (paths: string[]) => {
    paths.forEach((path) => objects.delete(path));
    return { error: null as unknown };
  });
  const rpc = vi.fn(async (name: string, args?: Record<string, any>) => {
    if (name === "sl_cleanup_claim")
      return { data: { lockers: locker ? ["locker"] : [] }, error: null };
    if (name === "sl_cleanup_batch")
      return {
        data: Array.from(rows.values()).slice(0, Math.min(cap, 50)),
        error: null,
      };
    if (name === "sl_cleanup_batch_finish") {
      let removed = 0;
      for (const id of args!.p_ids) {
        const item = rows.get(id);
        if (item && !objects.has(item.storage_path!)) {
          rows.delete(id);
          removed++;
        }
      }
      return { data: removed, error: null };
    }
    if (name === "sl_cleanup_finish") {
      const done = rows.size === 0;
      if (done) locker = false;
      return { data: done, error: null };
    }
    if (name === "sl_cleanup_queue") return { data: [], error: null };
    if (name === "sl_material_cleanup_finish")
      return { data: true, error: null };
    throw new Error(`Unexpected RPC ${name}`);
  });
  const db = {
    rpc,
    storage: { from: () => ({ remove }) },
  } as unknown as SupabaseClient;
  return { db, rpc, remove, rows, objects };
}
describe("bounded cleanup and token safety", () => {
  it("retains rows after partial storage failure and completes on retry", async () => {
    const f = fixture(3);
    f.remove.mockResolvedValueOnce({
      error: { message: "Storage unavailable" },
    });
    expect((await cleanup(f.db)).failed).toBe(1);
    expect(f.rows.size).toBe(3);
    expect(
      f.rpc.mock.calls.some(([name]) => name === "sl_cleanup_batch_finish"),
    ).toBe(false);
    expect((await cleanup(f.db)).lockersRemoved).toBe(1);
    expect(f.objects.size).toBe(0);
  });
  it("makes progress across capped responses and bounded runs for 1100 materials", async () => {
    const f = fixture(1100, 7);
    const first = await cleanup(f.db);
    expect(first.pending).toBeGreaterThan(0);
    expect(first.failed).toBe(0);
    expect(f.rows.size).toBeGreaterThan(0);
    expect(f.rows.size).toBeLessThan(1100);
    const second = await cleanup(f.db);
    expect(second.lockersRemoved).toBe(1);
    expect(second.failed).toBe(0);
    expect(f.rows.size).toBe(0);
    expect(f.objects.size).toBe(0);
  });
  it("reports an unsuccessful finalization as pending rather than successful cleanup", async () => {
    const f = fixture(0);
    f.rpc.mockImplementation(async (name) =>
      name === "sl_cleanup_claim"
        ? { data: { lockers: ["locker"] }, error: null }
        : name === "sl_cleanup_finish"
          ? { data: false, error: null }
          : { data: [], error: null },
    );
    expect(await cleanup(f.db)).toMatchObject({
      lockersRemoved: 0,
      failed: 0,
      pending: 1,
    });
  });
  it("keeps the stored object until all issued upload tokens are expired", async () => {
    const f = fixture();
    const item = {
      id: "file",
      storage_path: "owner/file.pdf",
      cleanup_not_before: new Date(Date.now() + 3600000).toISOString(),
    } as Material;
    expect(await removeMaterial(f.db, item)).toBe(false);
    expect(f.remove).not.toHaveBeenCalled();
    expect(f.rpc).not.toHaveBeenCalled();
    item.cleanup_not_before = new Date(0).toISOString();
    expect(await removeMaterial(f.db, item)).toBe(true);
    expect(f.remove).toHaveBeenCalledWith(["owner/file.pdf"]);
  });
  it("retains a failed database batch for a later retry", async () => {
    const f = fixture(3);
    const original = f.rpc.getMockImplementation()!;
    f.rpc.mockImplementation(async (name, args) =>
      name === "sl_cleanup_batch_finish"
        ? { data: null, error: { message: "Temporary failure" } }
        : original(name, args),
    );
    expect((await cleanup(f.db)).failed).toBe(1);
    expect(f.rows.size).toBe(3);
    f.rpc.mockImplementation(original);
    expect((await cleanup(f.db)).lockersRemoved).toBe(1);
  });
});
