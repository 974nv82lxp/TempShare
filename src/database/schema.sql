CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    storage_name TEXT NOT NULL UNIQUE,
    original_name TEXT NOT NULL,
    download_token TEXT NOT NULL UNIQUE,

    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,

    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,

    download_count INTEGER NOT NULL DEFAULT 0
        CHECK (download_count >= 0)
);

CREATE INDEX IF NOT EXISTS idx_files_download_token
ON files(download_token);

CREATE INDEX IF NOT EXISTS idx_files_expires_at
ON files(expires_at);
