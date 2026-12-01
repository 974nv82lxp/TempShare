import express from "express";
import multer from "multer";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { config } from "./config/config.js";
import { db } from "./database/database.js";

import healthRouter from "./routes/health.js";
import uploadRouter from "./routes/upload.js";
import downloadRouter from "./routes/download.js";

import { startCleanup, stopCleanup } from "./services/cleanup.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(currentDirectory, "..");

export const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(express.json({
    limit: "20kb"
}));

app.use(express.urlencoded({
    extended: false,
    limit: "20kb"
}));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        error: "Too many requests. Please try again later."
    }
});

app.use("/api", apiLimiter);

app.use("/api/health", healthRouter);
app.use("/api/upload", uploadRouter);
app.use("/f", downloadRouter);

app.get("/api", (req, res) => {
    res.json({
        success: true,
        application: "TempShare",
        version: "1.0.0"
    });
});

app.use(express.static(path.join(projectDirectory, "public")));

app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: "Resource not found"
    });
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (error instanceof multer.MulterError) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

        return res.status(status).json({
            success: false,
            error: error.code === "LIMIT_FILE_SIZE"
                ? "The file exceeds the 1000 MB upload limit."
                : "Invalid upload request."
        });
    }

    console.error("Application error:", error);

    res.status(500).json({
        success: false,
        error: "Internal server error"
    });
});

let server;

export function startServer() {
    if (server) return server;

    startCleanup();

    server = app.listen(config.port, () => {
        console.log("-----------------------------------");
        console.log("          TEMPSHARE");
        console.log("-----------------------------------");
        console.log(`Environment: ${config.environment}`);
        console.log(`Port: ${config.port}`);
        console.log(`URL: http://localhost:${config.port}`);
        console.log("Maximum file size: 1000 MB");
        console.log("File expiration: 2 hours");
        console.log("Automatic cleanup: enabled");
        console.log("-----------------------------------");
    });

    return server;
}

export async function stopServer() {
    stopCleanup();

    if (server) {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });

        server = undefined;
    }

    if (db.open) {
        db.close();
    }
}

const isMainModule =
    process.argv[1] &&
    import.meta.url === pathToFileURL(
        path.resolve(process.argv[1])
    ).href;

if (isMainModule) {
    startServer();

    const shutdown = async () => {
        try {
            await stopServer();
            process.exit(0);
        } catch (error) {
            console.error("Shutdown failed:", error);
            process.exit(1);
        }
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

