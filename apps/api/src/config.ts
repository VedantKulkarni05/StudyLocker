export const config = {
  clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY ?? "",
  clerkSecretKey: process.env.CLERK_SECRET_KEY ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  cleanupSecret: process.env.CLEANUP_SECRET ?? "",
  origins: (process.env.FRONTEND_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean),
};
export const configured = !!(
  config.clerkPublishableKey &&
  config.clerkSecretKey &&
  config.supabaseUrl &&
  config.supabaseKey &&
  config.serviceKey
);
