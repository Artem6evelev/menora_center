import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema"; // ВАЖНО: импортируем всё из схемы

const connectionString = process.env.DATABASE_URL!;
// Transaction pooling can assign a different server connection on each call.
const local = globalThis as typeof globalThis & {
  menoraDbClient?: ReturnType<typeof postgres>;
};
const client = local.menoraDbClient ?? postgres(connectionString, {
  prepare: false,
  max: 3,
  idle_timeout: 20,
  connect_timeout: 10,
});

// Retain a single pool across Next.js dev module reloads.
if (process.env.NODE_ENV === "development") local.menoraDbClient = client;
export const db = drizzle(client, { schema });
