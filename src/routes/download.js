import { Router } from "express";
import fs from "node:fs/promises";
import path from "node:path";

import { config } from "../config/config.js";
import { db } from "../database/database.js";

const router = Router();

const findFile = db.prepare(`
    SELECT *
    FROM files
    WHERE download_token = ?
`);

const deleteFileRecord = db.prepare(`
    DELETE FROM files
    WHERE id = ?
`);

const incrementDownloads = db.prepare(`
    UPDATE files
    SET download_count = download_count + 1
    WHERE id = ?
`);

router.get("/:token", async (req, res) => {
    const token = req.params.token;

    if (!/^[a-f0-9]{64}$/.test(token)) {
        return res.status(404).json({
            success: false,
            error: "File not found."
        });
    }

    const file = findFile.get(token);

    if (!file) {
        return res.status(404).json({
            success: false,
            error: "File not found or no longer available."
        });
    }

    if (file.expires_at <= Date.now()) {
        try {
            await fs.rm(
                path.join(config.uploadDirectory, file.storage_name),
                { force: true }
            );

            deleteFileRecord.run(file.id);
        } catch (error) {
            console.error("Expired file deletion failed:", error);
        }

        return res.status(410).json({
            success: false,
            error: "This file has expired and is no longer available."
        });
    }

    const filePath = path.join(
        config.uploadDirectory,
        file.storage_name
    );

    try {
        await fs.access(filePath);
    } catch {
        deleteFileRecord.run(file.id);

        return res.status(404).json({
            success: false,
            error: "The stored file is no longer available."
        });
    }

    incrementDownloads.run(file.id);

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/octet-stream");

    res.download(filePath, file.original_name, (error) => {
        if (error && !res.headersSent) {
            console.error("Download failed:", error);

            res.status(500).json({
                success: false,
                error: "Unable to download this file."
            });
        }
    });
});

export default router;
