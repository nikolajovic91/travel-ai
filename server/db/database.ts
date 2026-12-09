import { mkdirSync } from "node:fs";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { fileURLToPath } from "node:url";

const dataDir = fileURLToPath(new URL("../../data/", import.meta.url));
mkdirSync(dataDir, { recursive: true });

const sqlite = new Database(`${dataDir}travel.db`);
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite);
