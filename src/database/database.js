import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../config/config.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

fs.mkdirSync(path.dirname(config.databasePath), {
    recursive: true
});

fs.mkdirSync(config.uploadDirectory, {
    recursive: true
});

fs.mkdirSync(config.temporaryDirectory, {
    recursive: true
});

export const db = new Database(config.databasePath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

const schemaPath = path.join(currentDirectory, "schema.sql");
const schema = fs.readFileSync(schemaPath, "utf8");

db.exec(schema);

export function checkDatabase() {
    return db.prepare("SELECT 1 AS connected").get().connected === 1;
}

export function closeDatabase() {
    if (db.open) {
        db.close();
    }
}
