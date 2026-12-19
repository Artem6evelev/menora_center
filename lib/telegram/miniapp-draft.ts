import type { Draft } from "./miniapp-draft-schema";
export type { DraftAnswers, DraftFields } from "./miniapp-draft-schema";

// This draft cannot be used for authorization. Only open it after /start verifies
// the launch. A new Telegram proof or a changed server profile invalidates it.
const storageKey = "menorah:questionnaire:v1";
const lifetime = 15 * 60_000;

export function clearQuestionnaireDraft() {
  try { sessionStorage.removeItem(storageKey); }
  catch { /* Some WebViews disable storage. Never fall back to durable storage. */ }
}

export async function openQuestionnaireDraft(proof: string, version: string, signal: AbortSignal) {
  const { schema } = await import("./miniapp-draft-schema");
  if (signal.aborted) return;
  const encoder = new TextEncoder();
  // Never persist the signed launch, its HMAC, the encryption key, or raw answers.
  const keyBytes = await crypto.subtle.digest("SHA-256", encoder.encode(JSON.stringify([storageKey, proof, version])));
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt", "decrypt"]);
  let restored: Draft | undefined;
  let expires = Date.now() + lifetime;
  const saved = sessionStorage.getItem(storageKey);
  if (saved) {
    try {
      if (saved.length > 65536) throw new Error("oversized draft");
      const bytes = Uint8Array.from(atob(saved), char => char.charCodeAt(0));
      const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
      const result = schema.parse(JSON.parse(new TextDecoder().decode(raw)));
      if (result.expires <= Date.now() || result.expires > expires) throw new Error("expired draft");
      expires = result.expires;
      restored = result;
    } catch {
      // A different launch/account, changed revision, damaged or expired record.
      if (!signal.aborted) clearQuestionnaireDraft();
    }
  }
  if (signal.aborted) return;
  let sequence = 0, disposed = false;
  const dispose = () => { disposed = true; window.clearTimeout(timer); };
  const clear = () => { sequence++; clearQuestionnaireDraft(); };
  const timer = window.setTimeout(() => { dispose(); clear(); }, Math.max(0, expires - Date.now()));
  signal.addEventListener("abort", dispose, { once: true });
  return {
    restored, clear, dispose,
    async save(value: Draft) {
      if (disposed || signal.aborted) return;
      const current = ++sequence;
      const encoded = encoder.encode(JSON.stringify(schema.parse({ ...value, expires })));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
      if (disposed || signal.aborted || current !== sequence || Date.now() >= expires) return;
      const bytes = new Uint8Array(iv.length + encrypted.byteLength);
      bytes.set(iv);
      bytes.set(new Uint8Array(encrypted), iv.length);
      sessionStorage.setItem(storageKey, btoa(String.fromCharCode(...bytes)));
    },
  };
}
