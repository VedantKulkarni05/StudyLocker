# StudyLocker

A private workspace for exam notes, screenshots, documents, and useful links. Organize materials into subject lockers, set an expiry date, and recover expired lockers from Trash within 48 hours.

![StudyLocker landing page with example subject lockers](docs/images/studylocker-preview.png)

## Features

- Private accounts with email/password sign-in.
- Subject lockers with expiry dates and extensions.
- PDF, Word, and image uploads, plus saved links.
- Labels, search, filters, previews, and downloads.
- Trash and restoration with a new expiry date.
- Responsive layouts with light and dark themes.

## Built with

React, TypeScript, Vite, Tailwind CSS, Lucide icons, Node.js, Express, Clerk, and Supabase.

## Run locally

Requires Node.js **22.12+**, npm, and configured Clerk/Supabase projects.

```bash
npm ci
cp -n apps/web/.env.example apps/web/.env.local
cp -n apps/api/.env.example apps/api/.env.local
```

Fill in the local environment files and apply the database migrations using the [setup guide](docs/SETUP.md). Then start the app:

```bash
npm run dev
```

Open [localhost:5173](http://localhost:5173). Keep secret keys in the API environment file.

To run type checks, tests, and builds:

```bash
npm run check
```

## Status

Development preview. **41 tests, type checks, and builds passed** at the latest checkpoint. Public deployment, scheduled cleanup activation, and the remaining live release checks are pending.

## More details

[Setup](docs/SETUP.md) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Security](docs/SECURITY.md) · [Release checklist](docs/RELEASE.md) · [Next session](docs/STATUS.md)
