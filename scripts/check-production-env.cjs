/* Read only process.env. Never echo a value or decoded credential. */
const { checkEnvironment } = require("./telegram-env.cjs");
const env = process.env;
const failed = new Set(checkEnvironment(env).filter(row => !row.valid).map(row => row.name));
function requireValid(name, predicate) {
  try { if (!env[name] || !predicate(env[name])) failed.add(name); }
  catch { failed.add(name); }
}
const primary = "www.menorah-rishon.com";
requireValid("NEXT_PUBLIC_APP_URL", v => new URL(v).host === primary);
requireValid("DATABASE_URL", v => {
  const u = new URL(v);
  return !!u.username && !!u.password && u.hostname.endsWith(".supabase.com") ||
    !!u.username && !!u.password && /^db\.[a-z0-9]+\.supabase\.co$/.test(u.hostname);
});
requireValid("NEXT_PUBLIC_SUPABASE_URL", v => /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(v));
function storageKey(role, prefix) {
  return value => {
    const project = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
    const uri = new URL(env.DATABASE_URL);
    if (uri.hostname !== "db." + project + ".supabase.co" && !decodeURIComponent(uri.username).endsWith("." + project))
      return false;
    if (value.startsWith(prefix)) return /^[\w-]{24,}$/.test(value.slice(prefix.length));
    if (!/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) return false;
    const jwt = JSON.parse(Buffer.from(value.split(".")[1],"base64url").toString());
    return jwt.role === role && jwt.ref === project && (!jwt.exp || jwt.exp * 1000 > Date.now());
  };
}
requireValid("SUPABASE_SERVICE_ROLE_KEY", storageKey("service_role","sb_secret_"));
requireValid("NEXT_PUBLIC_SUPABASE_ANON_KEY", storageKey("anon","sb_publishable_"));
for (const name of ["SIGN_IN","SIGN_UP"]) {
  requireValid("NEXT_PUBLIC_CLERK_" + name + "_URL", v => v === (name === "SIGN_IN" ? "/sign-in" : "/sign-up"));
  requireValid("NEXT_PUBLIC_CLERK_" + name + "_FALLBACK_REDIRECT_URL", v => v === "/auth/complete");
  for (const key of ["NEXT_PUBLIC_CLERK_AFTER_" + name + "_UR","NEXT_PUBLIC_CLERK_AFTER_" + name + "_URL",
    "NEXT_PUBLIC_CLERK_" + name + "_FALLBACK_REDIRECT_UR","NEXT_PUBLIC_CLERK_" + name + "_FORCE_REDIRECT_URL"])
    if (env[key]) failed.add(key);
}
requireValid("EMAIL_USER", v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
requireValid("EMAIL_PASS", v => v.trim().length >= 8);
if (env.TELEGRAM_VIDEO_WORKER_MODE === "cron") {
  requireValid("VERCEL", v => v === "1");
  requireValid("VERCEL_ENV", v => v === "production");
  requireValid("VERCEL_PROJECT_PRODUCTION_URL", v => v === primary);
  requireValid("VERCEL_PROJECT_ID", v => /^prj_[A-Za-z0-9]+$/.test(v));
  requireValid("MENORAH_PRIMARY_PROJECT_ID", v => v === env.VERCEL_PROJECT_ID);
  requireValid("TELEGRAM_VIDEO_START_AT", v => new Date(v).toISOString() === v);
} else if (env.TELEGRAM_VIDEO_WORKER_MODE && env.TELEGRAM_VIDEO_WORKER_MODE !== "off") {
  failed.add("TELEGRAM_VIDEO_WORKER_MODE");
}
for (const name of [...failed].sort()) console.log(name);
process.exitCode = failed.size ? 1 : 0;
