import "server-only";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { unstable_rethrow } from "next/navigation";

// Only database reads may degrade. Never turn redirects, access checks or
// programming errors into empty content, or serialize SQL and bound values.
export function reportReadFailure(source: string, error: unknown) {
  unstable_rethrow(error);
  if (!(error instanceof DrizzleQueryError)) throw error;
  const cause = error.cause;
  const code = cause && "code" in cause ? cause.code : undefined;
  console.error("[public-content]", {
    source,
    code:
      typeof code === "string" && /^[A-Z0-9_]{4,32}$/.test(code)
        ? code
        : "QUERY_FAILED",
  });
}

export async function readPublic<T>(
  source: string,
  read: () => Promise<T>,
): Promise<T | undefined> {
  try {
    return await read();
  } catch (error) {
    reportReadFailure(source, error);
    return undefined;
  }
}
