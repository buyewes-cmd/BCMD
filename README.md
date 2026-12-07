# G & S Selections – Inventory website

A self-hosted website. All devices share one database stored on the server (`data/db.json`).

## Run on your own computer
    node server.js            # then open http://localhost:3000
    APP_PASSWORD=yourpassword node server.js   # choose your own password

## Put it online with its own address (https://something.com)
Upload this folder to any Node host (Render, Railway, Fly.io, a VPS, cPanel "Node.js app").
- Start command: `node server.js`
- Environment variable: `APP_PASSWORD` = the password staff type on the sign-in page (default if unset: GS2025 – change it!)
- Keep storage persistent: attach a disk/volume and set `DATA_DIR` to its path
  (the database file lives there; without a disk, hosts that wipe files on restart will lose data).
Then point your domain (e.g. inventory.yourcompany.com) at it in the host's "Custom domain" settings.

## Backup
Copy `db.json` from the data folder regularly.
