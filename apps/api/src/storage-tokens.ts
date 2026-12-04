// These tokens come from the trusted Storage API response. Supabase verifies
// their signature when used; this check only bounds the capability we expose.
export function tokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString("utf8"),
    );
    return typeof payload.exp === "number" && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}
export function uploadFitsHold(token: string, cleanupNotBefore: string) {
  const expiry = tokenExpiry(token),
    hold = Date.parse(cleanupNotBefore);
  return expiry !== null && expiry > Date.now() && expiry + 300000 <= hold;
}
export function readFitsExpiry(url: string, lockerExpiry: string) {
  try {
    const expiry = tokenExpiry(new URL(url).searchParams.get("token") ?? "");
    return (
      expiry !== null &&
      expiry > Date.now() &&
      expiry <= Date.parse(lockerExpiry) &&
      expiry <= Date.now() + 60000
    );
  } catch {
    return false;
  }
}
