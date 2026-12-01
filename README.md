# TempShare

Temporary file-sharing platform built with Node.js and Express.

## Features

- Anonymous file uploads
- Maximum individual file size: 1000 MB
- Automatic expiration after 2 hours
- Unique download links
- Local disk storage
- SQLite metadata database
- Automatic file cleanup
- Secure download validation

## Technology

- Node.js
- Express 5
- SQLite
- Multer
- HTML, CSS and JavaScript

## Development

Install dependencies:

npm install

Start development server:

npm run dev

Run tests:

npm test

## Configuration

Copy .env.example to .env and configure the application.

## Storage

Uploaded files are stored locally and automatically deleted
after their expiration time.
# TempShare
