---
title: Self-hosting the web app
description: Run the web app on your own Supabase and Vercel, create its GitHub App, and add the first users.
sidebar:
  order: 5
---

The web app shows the index to the people on the team: what is due, the roadmap, the kanban, every decision with what it touches and how it changed, the documents and the graph. There is no instance run by the project: whoever wants it hosts it, on free plans of Supabase and Vercel. Your agents do not need it; the command and the plugin work without it.

One person sets it up once. After that, linking a repo is installing a GitHub App on it, and teammates only sign in.

## What you need

- A [Supabase](https://supabase.com) project: the database (an index, which can always be rebuilt from the repos) and the sign-in.
- A [Vercel](https://vercel.com) project: the web app, Next.js.
- A GitHub account or organisation that owns the repos you want to index.
- On your machine: Node 22 or later, a clone of this repo and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

## 1. The database

1. Create a Supabase project. Pick the region closest to your team; the index holds a copy of the indexed documents.
2. Apply the schema, which lives only in [supabase/migrations](../supabase/migrations):

   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

3. In the Supabase dashboard, under Authentication, turn off sign-ups: users are created by an administrator (step 4). Set the Site URL to the address the web app will have.
4. From Project Settings → API keys, note the project URL, the publishable key and a secret key.

## 2. The web app on Vercel

Create a Vercel project from your fork or clone of the repo, with **root directory `apps/web`**. Vercel installs the whole monorepo and builds the app. Set these environment variables:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` |
| `SUPABASE_SECRET_KEY` | `sb_secret_…`, server side only: it writes the index and manages users |
| `PLANCIA_TIME_ZONE` | Optional, e.g. `Europe/Rome`: the time zone of "since yesterday" and of the dates on screen (UTC when missing) |

Or start from the button, which asks for the same variables:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLorenzoLodigiani%2Fplancia&root-directory=apps%2Fweb&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,SUPABASE_SECRET_KEY&envDescription=The%20URL%20and%20keys%20of%20your%20Supabase%20project&project-name=plancia)

## 3. The first administrator

The admin script runs from your clone and reads the keys from `apps/web/.env.local`:

```bash
cp apps/web/.env.local.example apps/web/.env.local    # then fill in the URL and the two keys
npm install
npm run admin -w @plancia/web -- create-user you@example.com "Your Name" --admin
```

It prints an initial password, shown only once. Sign in to the web app with it and change it from your profile.

## 4. The GitHub App

As the administrator, open `/setup/github` on the web app and create the App. GitHub opens with everything filled in (GitHub's manifest flow): the App asks only to read the contents and metadata of the repos it is installed on, and to receive their pushes. The keys GitHub returns are stored in your database, read only by the server.

The App is private to the account that creates it, so create it from the account or organisation that owns the repos.

## 5. Linking a repo

1. The repo needs its `.plancia/schema.yaml` (see [Getting started](getting-started.md)).
2. Create its workspace and give yourself access:

   ```bash
   npm run admin -w @plancia/web -- link "My project" owner/repo you@example.com [branch]
   ```

3. Install the GitHub App on the repo from `/setup/github`, then press **Index now** for the first run.

From then on every push to the workspace's branch is indexed, with nothing added to the repo. To unlink a repo, uninstall the App from it and delete the workspace.

## Teammates

```bash
npm run admin -w @plancia/web -- create-user ana@example.com "Ana"
npm run admin -w @plancia/web -- grant-access ana@example.com owner/repo
```

Other commands of the script: `list` (workspaces and their last indexing), `usage [days]` (on how many days each user opened Plancia), `create-workspace`.

## Updating

Pull the new version and deploy it on Vercel. When a release adds migrations, run `supabase db push` before the new web app goes live: the two change together. If the index tables were recreated, press **Index now** on each workspace; the repos are the truth, so nothing is lost.
