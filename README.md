# StudyLocker

StudyLocker is a private workspace for exam prep. Create a locker for each subject, keep your notes and resources together, and set an expiry date for when you’re done studying.

## Features

- **Private subject lockers.** Sign in with Clerk and save PDFs, Word documents, images, and links by subject.
- **Search and organize.** Search locker names, sort by expiry, and filter study materials by file type or label.
- **PDF preview and markup.** Search inside PDFs, highlight text, add notes or drawings, and download an annotated copy. The original stays in your locker.
- **Expiry and recovery.** Extend a locker’s deadline or restore it from Trash within 48 hours with a new expiry date.
- **Responsive themes.** Use light mode, follow your system, or pick from Standard, Midnight, and Paper dark palettes.

## Demo

https://github.com/user-attachments/assets/4156acaa-2f81-41e1-9550-28f0ee1738ab

[Download the 45-second demo (MP4)](docs/demo/studylocker-demo.mp4)

Music by DeltaX-Music. [Kola on Pixabay](https://pixabay.com/music/upbeat-kola-332557/).

## Showcase

**My Lockers** gives you an overview of your subjects and upcoming expiries.

![StudyLocker desktop dashboard with subject lockers, search, and an upcoming expiry notice](docs/images/studylocker-dashboard.png)

**Locker detail** brings uploads, saved links, labels, and expiry controls together.

![StudyLocker dark locker detail with study materials and expiry controls](docs/images/studylocker-locker-detail-dark.png)



## Tech stack

React, TypeScript, Vite, and Tailwind CSS on the frontend, with Lenis for landing-page scrolling. Express and Node.js power the API, with Clerk for authentication, Supabase for the database and private storage, and EmbedPDF for PDF preview and annotation.

## Run locally

You’ll need **Node.js 22.12+**, npm, and Clerk and Supabase projects.

```bash
npm ci
cp -n apps/web/.env.example apps/web/.env.local
cp -n apps/api/.env.example apps/api/.env.local
```

Add your local environment values and apply the database migrations using the [setup guide](docs/SETUP.md). Then start the app:

```bash
npm run dev
```

Open [localhost:5173](http://localhost:5173). Run `npm run check` for type checks, tests, and builds.

## Project docs

[Setup](docs/SETUP.md) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Security](docs/SECURITY.md) · [Release checklist](docs/RELEASE.md)
