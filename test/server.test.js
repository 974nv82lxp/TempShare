import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import { app } from "../src/server.js";
import { db, closeDatabase } from "../src/database/database.js";
import { config } from "../src/config/config.js";

let server;
let baseUrl;

before(async () => {
    server = app.listen(0);

    await new Promise((resolve) => {
        server.once("listening", resolve);
    });

    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }

    closeDatabase();
});

test("Health endpoint returns HTTP 200", async () => {
    const response = await fetch(`${baseUrl}/api/health`);

    assert.equal(response.status, 200);
});

test("Health endpoint confirms database connection", async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    const body = await response.json();

    assert.equal(body.success, true);
    assert.equal(body.application, "TempShare");
    assert.equal(body.database, "connected");
});

test("API returns application information", async () => {
    const response = await fetch(`${baseUrl}/api`);

    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.application, "TempShare");
    assert.equal(body.version, "1.0.0");
});

test("Unknown API routes return HTTP 404", async () => {
    const response = await fetch(`${baseUrl}/api/does-not-exist`);

    assert.equal(response.status, 404);
});

test("Upload endpoint rejects requests without a file", async () => {
    const response = await fetch(`${baseUrl}/api/upload`, {
        method: "POST"
    });

    assert.equal(response.status, 400);
});

test("File upload, download and expiration work correctly", async () => {
    const form = new FormData();

    form.append(
        "file",
        new Blob(["TempShare upload test"], {
            type: "text/plain"
        }),
        "sample.txt"
    );

    const uploadResponse = await fetch(`${baseUrl}/api/upload`, {
        method: "POST",
        body: form
    });

    assert.equal(uploadResponse.status, 201);

    const uploadBody = await uploadResponse.json();

    assert.equal(uploadBody.success, true);
    assert.equal(uploadBody.file.name, "sample.txt");
    assert.equal(uploadBody.file.size, 21);

    assert.ok(uploadBody.file.downloadUrl.startsWith("/f/"));

    const token = uploadBody.file.downloadUrl.split("/").pop();

    assert.match(token, /^[a-f0-9]{64}$/);

    let record = db.prepare(`
        SELECT *
        FROM files
        WHERE download_token = ?
    `).get(token);

    assert.ok(record);

    assert.equal(
        record.expires_at - record.created_at,
        2 * 60 * 60 * 1000
    );

    const storedPath = path.join(
        config.uploadDirectory,
        record.storage_name
    );

    await fs.access(storedPath);

    const downloadResponse = await fetch(
        `${baseUrl}${uploadBody.file.downloadUrl}`
    );

    assert.equal(downloadResponse.status, 200);

    const downloadedContent = await downloadResponse.text();

    assert.equal(downloadedContent, "TempShare upload test");

    record = db.prepare(`
        SELECT *
        FROM files
        WHERE download_token = ?
    `).get(token);

    assert.equal(record.download_count, 1);

    db.prepare(`
        UPDATE files
        SET expires_at = ?
        WHERE download_token = ?
    `).run(Date.now() - 1000, token);

    const expiredResponse = await fetch(
        `${baseUrl}${uploadBody.file.downloadUrl}`
    );

    assert.equal(expiredResponse.status, 410);

    const deletedRecord = db.prepare(`
        SELECT *
        FROM files
        WHERE download_token = ?
    `).get(token);

    assert.equal(deletedRecord, undefined);

    await assert.rejects(fs.access(storedPath));
});

