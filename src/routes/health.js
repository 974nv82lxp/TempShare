import { Router } from "express";
import { checkDatabase } from "../database/database.js";

const router = Router();

router.get("/", (req, res) => {
    try {
        const databaseConnected = checkDatabase();

        res.status(200).json({
            success: true,
            application: "TempShare",
            status: "healthy",
            database: databaseConnected ? "connected" : "disconnected",
            timestamp: new Date().toISOString()
        });
    } catch {
        res.status(503).json({
            success: false,
            application: "TempShare",
            status: "unhealthy",
            database: "disconnected"
        });
    }
});

export default router;
