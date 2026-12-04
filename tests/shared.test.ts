import { describe, it, expect } from "vitest";
import {
  canRestore,
  isTrashed,
  recoveryDeadline,
  linkSchema,
  uploadSchema,
  MAX_FILE_BYTES,
  type Locker,
} from "../packages/shared/src/index";
const now = Date.parse("2026-12-05T12:00:00Z");
const locker: Locker = {
  id: "a",
  owner_id: "alice",
  name: "ML",
  expires_at: new Date(now).toISOString(),
  trashed_at: null,
  cleanup_claimed_at: null,
  created_at: new Date(now - 86400000).toISOString(),
};
describe("expiry boundaries", () => {
  it("treats the exact expiry instant as Trash without waiting for a worker", () => {
    expect(isTrashed(locker, now - 1)).toBe(false);
    expect(isTrashed(locker, now)).toBe(true);
  });
  it("ends recovery at exactly 48 hours", () => {
    const deadline = recoveryDeadline(locker);
    expect(canRestore(locker, deadline - 1)).toBe(true);
    expect(canRestore(locker, deadline)).toBe(false);
  });
  it("uses manual Trash time and forbids recovery after a cleanup claim", () => {
    const manual = {
      ...locker,
      expires_at: new Date(now + 86400000).toISOString(),
      trashed_at: new Date(now).toISOString(),
    };
    expect(recoveryDeadline(manual)).toBe(now + 48 * 3600000);
    expect(
      canRestore(
        { ...manual, cleanup_claimed_at: new Date(now).toISOString() },
        now,
      ),
    ).toBe(false);
  });
  it("treats equivalent timezone offsets as the same expiry", () => {
    expect(
      isTrashed({ ...locker, expires_at: "2026-12-05T17:30:00+05:30" }, now),
    ).toBe(true);
  });
});
describe("material validation", () => {
  it("rejects executable URLs and accepts ordinary web links", () => {
    expect(
      linkSchema.safeParse({ name: "Notes", url: "javascript:alert(1)" })
        .success,
    ).toBe(false);
    expect(
      linkSchema.safeParse({ name: "Notes", url: "https://example.com/a" })
        .success,
    ).toBe(true);
  });
  it("rejects unsupported formats, mismatched MIME, empty files and oversized uploads", () => {
    const valid = {
      name: "notes.pdf",
      mimeType: "application/pdf",
      size: MAX_FILE_BYTES,
    };
    expect(uploadSchema.safeParse(valid).success).toBe(true);
    for (const change of [
      { name: "notes.exe" },
      { mimeType: "text/html" },
      { size: 0 },
      { size: MAX_FILE_BYTES + 1 },
    ])
      expect(uploadSchema.safeParse({ ...valid, ...change }).success).toBe(
        false,
      );
  });
});
