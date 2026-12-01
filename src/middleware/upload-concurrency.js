import { config } from "../config/config.js";

let activeUploads = 0;

export function uploadConcurrency(req, res, next) {
    if (activeUploads >= config.maxConcurrentUploads) {
        return res.status(429).json({
            success: false,
            error: "Too many simultaneous uploads. Please try again later."
        });
    }

    activeUploads++;

    let released = false;

    const release = () => {
        if (released) return;

        released = true;
        activeUploads--;
    };

    res.once("finish", release);
    res.once("close", release);

    next();
}

export function getActiveUploads() {
    return activeUploads;
}
