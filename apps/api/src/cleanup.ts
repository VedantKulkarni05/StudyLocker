import type { SupabaseClient } from "@supabase/supabase-js";
import type { Material } from "@studylocker/shared";
import { throwDb, rpc } from "./db.js";

// The caller must obtain this material through an owned mutation or an
// administrator-only cleanup queue, never from request JSON.
export async function removeMaterial(db: SupabaseClient, item: Material) {
  const notBefore = Date.parse(item.cleanup_not_before);
  if (!Number.isFinite(notBefore) || notBefore > Date.now()) return false;
  if (item.storage_path) {
    const result = await db.storage
      .from("study-materials")
      .remove([item.storage_path]);
    throwDb(result.error);
  }
  return await rpc<boolean>(db, "sl_material_cleanup_finish", {
    p_id: item.id,
  });
}

export async function cleanup(db: SupabaseClient) {
  const claim = await rpc<{ lockers: string[] }>(db, "sl_cleanup_claim");
  const stats = {
    lockersRemoved: 0,
    materialsRemoved: 0,
    failed: 0,
    pending: 0,
  };
  let remaining = 1000;
  const deadline = Date.now() + 25000;
  for (const id of claim.lockers) {
    let failed = false;
    while (remaining > 0 && Date.now() < deadline) {
      const batch = await db.rpc("sl_cleanup_batch", { p_locker: id });
      if (batch.error) {
        stats.failed++;
        failed = true;
        break;
      }
      const items = (batch.data ?? []) as Material[];
      if (!items.length) break;
      const paths = items.flatMap((item) =>
        item.storage_path ? [item.storage_path] : [],
      );
      if (paths.length) {
        const removed = await db.storage.from("study-materials").remove(paths);
        if (removed.error) {
          stats.failed++;
          failed = true;
          break;
        }
      }
      const finished = await db.rpc("sl_cleanup_batch_finish", {
        p_locker: id,
        p_ids: items.map((item) => item.id),
      });
      if (finished.error || Number(finished.data) !== items.length) {
        stats.failed++;
        failed = true;
        break;
      }
      stats.materialsRemoved += items.length;
      remaining -= items.length;
    }
    if (failed) continue;
    const finished = await db.rpc("sl_cleanup_finish", { p_locker: id });
    if (finished.error) stats.failed++;
    else if (finished.data) stats.lockersRemoved++;
    else stats.pending++;
    if (remaining <= 0 || Date.now() >= deadline) break;
  }
  if (remaining > 0 && Date.now() < deadline) {
    const queue = await db.rpc("sl_cleanup_queue");
    throwDb(queue.error);
    for (const item of (queue.data ?? []) as Material[]) {
      if (Date.now() >= deadline) {
        stats.pending++;
        break;
      }
      try {
        if (await removeMaterial(db, item)) stats.materialsRemoved++;
        else stats.pending++;
      } catch {
        stats.failed++;
      }
    }
  } else stats.pending++;
  console.info("StudyLocker cleanup", stats);
  return stats;
}
