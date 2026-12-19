import "server-only";

// The SDK supplies a default bearer token. An opaque API key is not a user JWT.
export function storageOptions(url: string, key: string) {
  const base = new URL(url);
  if (base.username || base.password || base.pathname !== "/" || base.search || base.hash ||
      (base.protocol !== "https:" && !(process.env.NODE_ENV !== "production" &&
        base.protocol === "http:" && base.hostname === "127.0.0.1"))) {
    throw Error("storage_unavailable");
  }
  const serverFetch: typeof fetch = (input, init) => {
    const target = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (target.origin !== base.origin || !target.pathname.startsWith("/storage/v1/"))
      throw Error("storage_unavailable");
    const headers = new Headers(init?.headers);
    if (key.startsWith("sb_secret_")) headers.delete("authorization");
    else if (!key.startsWith("eyJ")) throw Error("storage_unavailable");
    headers.set("apikey", key);
    const deadline = AbortSignal.timeout(12_000);
    const signal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    return fetch(input, { ...init, headers, signal, redirect: "error" });
  };
  return {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: serverFetch },
  };
}
