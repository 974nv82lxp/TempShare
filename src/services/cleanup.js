import fs from "node:fs/promises";
import path from "node:path";

import { config } from "../config/config.js";
import { db } from "../database/database.js";

export async function cleanupExpiredFiles() {
    const now = Date.now();

    const expiredFiles = db.prepare(`
        SELECT id, storage_name
        FROM files
        WHERE expires_at <= ?
    `).all(now);

    let deleted = 0;
    let failed = 0;

    for (const file of expiredFiles) {
        const filePath = path.join(
            config.uploadDirectory,
            file.storage_name
        );

        try {
            await fs.rm(filePath, { force: true });

            db.prepare(`
                DELETE FROM files
                WHERE id = ?
            `).run(file.id);

            deleted++;
        } catch (error) {
            failed++;
            console.error(
                `Could not delete expired file ${file.id}:`,
                error
            );
        }
    }

    if (deleted > 0 || failed > 0) {
        console.log(
            `Expiration cleanup: ${deleted} deleted, ${failed} failed.`
        );
    }

    return { deleted, failed };
}

let cleanupTimer;

export function startCleanup() {
    if (cleanupTimer) return;

    cleanupExpiredFiles().catch((error) => {
        console.error("Initial cleanup failed:", error);
    });

    cleanupTimer = setInterval(() => {
        cleanupExpiredFiles().catch((error) => {
            console.error("Scheduled cleanup failed:", error);
        });
    }, config.cleanupIntervalMinutes * 60 * 1000);

    cleanupTimer.unref();
}

export function stopCleanup() {
    if (cleanupTimer) {
        clearInterval(cleanupTimer);
        cleanupTimer = undefined;
    }
}
