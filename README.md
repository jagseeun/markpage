# MarkPage

MarkPage is a desktop-first Markdown book viewer. It paginates long Markdown
documents in the browser, keeps the original file out of the server, and stores
only document metadata, reading history, and highlight ranges.

## Development

```bash
npm install
cp .env.example .env
npm run prisma:generate
npm run dev
```

For full persistence, set `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, and
at least one OAuth provider in `.env`, then run:

```bash
npm run prisma:migrate
```

Uploaded Markdown source is saved only in the browser's IndexedDB so recent
documents can reopen on the same device without server-side file storage.
