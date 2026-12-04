import { z } from "zod";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_ACCOUNT_BYTES = 100 * 1024 * 1024;
export const RECOVERY_MS = 48 * 60 * 60 * 1000;
export const LABELS = [
  "Notes",
  "PYQ",
  "Cheatsheet",
  "Revision",
  "Important",
] as const;
export const FILE_TYPES: Record<string, string[]> = {
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  webp: ["image/webp"],
};
export const labelSchema = z.enum(LABELS).nullable().default(null);
export const lockerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  expiresAt: z.iso.datetime({ offset: true }),
});
export const linkSchema = z.object({
  name: z.string().trim().min(1).max(160),
  url: z
    .url()
    .refine(
      (value) => ["http:", "https:"].includes(new URL(value).protocol),
      "Use an http or https URL",
    ),
  label: labelSchema,
});
export const uploadSchema = z
  .object({
    name: z.string().trim().min(1).max(180),
    size: z.number().int().positive().max(MAX_FILE_BYTES),
    mimeType: z.string().max(160),
    label: labelSchema,
  })
  .superRefine((file, ctx) => {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!FILE_TYPES[extension]?.includes(file.mimeType))
      ctx.addIssue({
        code: "custom",
        path: ["mimeType"],
        message: "Use a supported PDF, Word document, JPG, PNG, or WebP image.",
      });
  });
export type Label = (typeof LABELS)[number];
export interface Locker {
  id: string;
  owner_id: string;
  name: string;
  expires_at: string;
  trashed_at: string | null;
  cleanup_claimed_at: string | null;
  created_at: string;
  material_count?: number;
  size_bytes?: number;
}
export interface Material {
  id: string;
  locker_id: string;
  kind: "file" | "link";
  name: string;
  label: Label | null;
  url: string | null;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number;
  state: "pending" | "ready" | "deleting";
  created_at: string;
  cleanup_not_before: string;
  upload_authorized_at: string | null;
  verified_at: string | null;
}
export function recoveryDeadline(locker: Locker): number {
  return Date.parse(locker.trashed_at ?? locker.expires_at) + RECOVERY_MS;
}
export function isTrashed(locker: Locker, now = Date.now()): boolean {
  return !!locker.trashed_at || Date.parse(locker.expires_at) <= now;
}
export function canRestore(locker: Locker, now = Date.now()): boolean {
  return (
    isTrashed(locker, now) &&
    !locker.cleanup_claimed_at &&
    recoveryDeadline(locker) > now
  );
}
export function formatBytes(bytes: number): string {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
export function browserMime(name: string, type: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return type || FILE_TYPES[ext]?.[0] || "application/octet-stream";
}
export function toLocalInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
