import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "./config.js";

const boundedFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    signal: AbortSignal.any([
      AbortSignal.timeout(10000),
      ...(init?.signal ? [init.signal] : []),
    ]),
  });

export function userClient(token: string): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseKey, {
    accessToken: async () => token,
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: boundedFetch },
  });
}
export function adminClient(): SupabaseClient {
  return createClient(config.supabaseUrl, config.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: boundedFetch },
  });
}
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
const errors: Record<string, [number, string]> = {
  RATE_LIMITED: [429, "Too many requests. Wait a minute and try again."],
  LOCKER_LIMIT: [
    409,
    "Your account can hold up to 50 lockers, including Trash.",
  ],
  MATERIAL_LIMIT: [
    409,
    "Your account can hold up to 500 materials, including pending uploads and Trash.",
  ],
  LOCKER_MATERIAL_LIMIT: [409, "A locker can hold up to 200 materials."],
  NOT_FOUND: [404, "That item could not be found."],
  UNAUTHORIZED: [401, "Sign in to continue."],
  INVALID_EXPIRY: [400, "Choose a later expiry date and time."],
  LOCKER_EXPIRED: [409, "This locker has expired or moved to Trash."],
  RECOVERY_ENDED: [409, "The 48-hour recovery window has ended."],
  CLEANUP_STARTED: [
    409,
    "Permanent cleanup has started. This locker can no longer be restored.",
  ],
  NOT_IN_TRASH: [409, "This locker is already active."],
  STORAGE_FULL: [
    413,
    "Your 100 MB allowance is full. Pending uploads reserve 20 MB each until verified; Trash and files awaiting cleanup also count.",
  ],
  INVALID_FILE: [400, "Use a supported file type, between 1 byte and 20 MB."],
  INVALID_LABEL: [400, "Choose a supported label."],
  INVALID_URL: [400, "Enter a valid http or https link."],
  UPLOAD_MISSING: [409, "The upload is not complete. Try again."],
  UPLOAD_MISMATCH: [
    400,
    "The uploaded file does not match its declared size or type. Remove it and try again.",
  ],
  INVALID_ACTION: [409, "This action is no longer available."],
};
export function throwDb(
  error: { message: string; code?: string } | null,
): void {
  if (!error) return;
  const match = errors[error.message];
  if (match) throw new ApiError(match[0], error.message, match[1]);
  if (
    error.code === "23514" ||
    error.code === "23502" ||
    error.code === "22P02"
  )
    throw new ApiError(400, "INVALID_INPUT", "Check the values and try again.");
  // Do not return database, policy, or provider internals to the browser.
  console.error("Database operation failed:", error.code ?? "unknown");
  throw new ApiError(
    503,
    "SERVICE_UNAVAILABLE",
    "The storage service is temporarily unavailable. Please try again.",
  );
}
export async function rpc<T>(
  db: SupabaseClient,
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  throwDb(error);
  return (Array.isArray(data) && name !== "sl_summary" ? data[0] : data) as T;
}
