import { Router } from "express";
import multer from "multer";
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileTypeFromFile } from "file-type";
import rateLimit from "express-rate-limit";

import { config } from "../config/config.js";
import { db } from "../database/database.js";
import { uploadConcurrency } from "../middleware/upload-concurrency.js";

const router = Router();

const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.uploadsPer15Minutes,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        error: "Upload limit reached. Please try again later."
    }
});

const diskStorage = multer.diskStorage({
    destination: config.temporaryDirectory,

    filename: (req, file, callback) => {
        callback(null, randomUUID());
    }
});

const uploader = multer({
    storage: diskStorage,

    limits: {
        fileSize: config.maxFileSizeBytes,
        files: 1,
        fields: 0,
        parts: 1
    }
});

const insertFile = db.prepare(`
    INSERT INTO files (
        storage_name,
        original_name,
        download_token,
        mime_type,
        file_size,
        created_at,
        expires_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
`);

function cleanOriginalName(name) {
    const baseName = path.basename(
        path.win32.basename(name)
    );

    const cleaned = baseName
        .replace(/[\x00-\x1f\x7f]/g, "")
        .trim();

    if (!cleaned || cleaned === "." || cleaned === "..") {
        return "download";
    }

    return cleaned.slice(0, 255);
}

router.post(
    "/",
    uploadLimiter,
    uploadConcurrency,
    (req, res, next) => {
        uploader.single("file")(req, res, async (error) => {
            if (error) {
                return next(error);
            }

            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: "Please select a file to upload."
                });
            }

            const temporaryPath = req.file.path;
            const storageName = randomUUID();
            const token = randomBytes(32).toString("hex");

            const finalPath = path.join(
                config.uploadDirectory,
                storageName
            );

            let fileMoved = false;

            try {
                const detectedType = await fileTypeFromFile(temporaryPath);

                const mimeType =
                    detectedType?.mime || "application/octet-stream";

                const originalName = cleanOriginalName(req.file.originalname);

                const now = Date.now();

                const expiresAt =
                    now + config.expirationHours * 60 * 60 * 1000;

                await fs.rename(temporaryPath, finalPath);
                fileMoved = true;

                insertFile.run(
                    storageName,
                    originalName,
                    token,
                    mimeType,
                    req.file.size,
                    now,
                    expiresAt
                );

                return res.status(201).json({
                    success: true,
                    message: "File uploaded successfully.",
                    file: {
                        name: originalName,
                        size: req.file.size,
                        mimeType,
                        downloadUrl: `/f/${token}`,
                        expiresAt: new Date(expiresAt).toISOString(),
                        expiresInSeconds:
                            Math.floor((expiresAt - Date.now()) / 1000)
                    }
                });
            } catch (uploadError) {
                if (fileMoved) {
                    await fs.rm(finalPath, { force: true }).catch(() => {});
                }

                console.error("Upload processing failed:", uploadError);

                if (res.headersSent) {
                    return next(uploadError);
                }

                return res.status(500).json({
                    success: false,
                    error: "Unable to process the uploaded file."
                });
            } finally {
                await fs.rm(temporaryPath, { force: true }).catch(() => {});
            }
        });
    }
);

export default router;
