import { describe, it, expect } from "vitest";
import { uploadFitsHold, readFitsExpiry } from "../apps/api/src/storage-tokens";
const token = (exp: number) =>
  `header.${Buffer.from(JSON.stringify({ exp: exp / 1000 })).toString("base64url")}.signature`;
describe("provider capability deadlines", () => {
  it("refuses upload tokens that outlive the cleanup hold or lack an expiry", () => {
    const hold = new Date(Date.now() + 3 * 3600000).toISOString();
    expect(uploadFitsHold(token(Date.now() + 2 * 3600000), hold)).toBe(true);
    expect(uploadFitsHold(token(Date.now() + 4 * 3600000), hold)).toBe(false);
    expect(uploadFitsHold("invalid", hold)).toBe(false);
  });
  it("never exposes a provider read token beyond the locker expiry or 60 seconds", () => {
    const url = (ms: number) =>
      `https://storage.example/file?token=${token(ms)}`;
    expect(
      readFitsExpiry(
        url(Date.now() + 20000),
        new Date(Date.now() + 30000).toISOString(),
      ),
    ).toBe(true);
    expect(
      readFitsExpiry(
        url(Date.now() + 40000),
        new Date(Date.now() + 30000).toISOString(),
      ),
    ).toBe(false);
    expect(
      readFitsExpiry(
        url(Date.now() + 120000),
        new Date(Date.now() + 3600000).toISOString(),
      ),
    ).toBe(false);
    expect(
      readFitsExpiry(
        "https://storage.example/file",
        new Date(Date.now() + 3600000).toISOString(),
      ),
    ).toBe(false);
  });
});
