import "dotenv/config";
import path from "node:path";

const numberSetting = (name, fallback, minimum, maximum) => {
    const value = Number(process.env[name] ?? fallback);

    if (!Number.isInteger(value) || value < minimum || value > maximum) {
        throw new Error(`Invalid configuration value: ${name}`);
    }

    return value;
};

export const config = {
    environment: process.env.NODE_ENV || "development",
    port: numberSetting("PORT", 3000, 1, 65535),

    maxFileSizeBytes:
        numberSetting("MAX_FILE_SIZE_MB", 1000, 1, 1000) * 1024 * 1024,

    expirationHours:
        numberSetting("FILE_EXPIRATION_HOURS", 2, 1, 24),

    maxConcurrentUploads:
        numberSetting("MAX_CONCURRENT_UPLOADS", 3, 1, 20),

    uploadsPer15Minutes:
        numberSetting("MAX_UPLOADS_PER_15_MINUTES", 10, 1, 1000),

    cleanupIntervalMinutes:
        numberSetting("CLEANUP_INTERVAL_MINUTES", 1, 1, 60),

    databasePath: path.resolve(
        process.env.DATABASE_PATH || "./data/tempshare.db"
    ),

    uploadDirectory: path.resolve(
        process.env.UPLOAD_DIRECTORY || "./storage/uploads"
    ),

    temporaryDirectory: path.resolve(
        process.env.TEMP_DIRECTORY || "./storage/temporary"
    )
};
