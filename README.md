# 4Christ

A Christian support platform where members can share what they are facing, by name or anonymously to the care team, and receive a private reply from an approved Christian adviser.

This repository contains the standalone **Next.js app for Vercel**, using **Google sign-in through Auth.js** and **Turso/libSQL for persistent storage**. The earlier ChatGPT Sites deployment is separate.

## What works today

- Named or anonymous conversation submissions across six support topics.
- A member inbox with replies, follow-up messages, closure, reopening, and deletion.
- A shared adviser inbox with assignment, search, and filters.
- An admin dashboard for team roles, conversation totals, assignment overrides, and conversation management.
- Server-side ownership and role checks, verified Google email sign-in, encrypted session cookies, same-origin writes, input limits, and basic message throttling.

The current integration suite contains **78 checks** against a local production server and disposable database. It uses generated session cookies; real Google OAuth and hosted Turso access must also be checked on the deployed app.

## Vercel project fields

Import [skorches/4christ](https://github.com/skorches/4christ) into Vercel. Use these values on import or under the project's build and deployment settings:

| Field | Value for this repository |
| --- | --- |
| Git repository | `skorches/4christ` |
| Project name | `4christ`, or another available name |
| Framework preset | **Next.js** |
| Root directory | Repository root: `./` |
| Production branch | `main` |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | Leave automatic; keep the override disabled |
| Node.js version | **22.x**, matching `package.json` |

`vercel.json` already sets the framework, install command, and build command. The local checkout folder may be named `4christ-vercel`, but that folder name is **not** the Vercel root directory: the app files are at the GitHub repository root.

Vercel's documentation explains [build settings](https://vercel.com/docs/builds/configure-a-build) and [Node.js version selection](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

## Vercel environment variables

Open **Project Settings → Environment Variables**. Add the following values for **Production**, then deploy or redeploy. For Preview and Development, use their own settings and database.

The examples below are placeholders, not working credentials. Enter raw values in Vercel without surrounding quotation marks. All variables are server-side; none need a `NEXT_PUBLIC_` prefix.

| Name | Required for this setup? | What to enter / where to get it |
| --- | --- | --- |
| `AUTH_SECRET` | Yes | A newly generated random secret; use the command below |
| `AUTH_GOOGLE_ID` | Yes | The client ID of a Google OAuth **Web application** client |
| `AUTH_GOOGLE_SECRET` | Yes | The client secret from that same Google OAuth client |
| `AUTH_URL` | Yes for this deployment guide | The exact production origin, such as `https://YOUR-PROJECT.vercel.app`; no path or trailing slash |
| `TURSO_DATABASE_URL` | Yes | Your hosted Turso database URL, typically `libsql://YOUR-DATABASE.turso.io` |
| `TURSO_AUTH_TOKEN` | Yes for the hosted database | A database token with permission to read and write that database |
| `ADMIN_EMAILS` | Yes to bootstrap admin access | Your verified Google sign-in email; separate multiple admins with commas |
| `ADVISER_EMAILS` | Optional | Comma-separated approved adviser emails, or leave empty and approve advisers in the admin dashboard |

Generate `AUTH_SECRET` locally:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Store the result as a secret in Vercel. Keep it stable across redeployments; replacing it invalidates existing sessions. Mark `AUTH_SECRET`, `AUTH_GOOGLE_SECRET`, and `TURSO_AUTH_TOKEN` as sensitive where Vercel offers that option. Keep personal role allowlists out of the public repository too.

Auth.js can usually infer its host, but this app also uses `AUTH_URL` for its own write-origin checks. Set it to the domain members actually use. Vercel is automatically recognized as a trusted host by Auth.js, so adding `AUTH_TRUST_HOST` is normally unnecessary there. See [Auth.js deployment guidance](https://authjs.dev/getting-started/deployment).

Environment changes apply to new deployments. See [Vercel environment variables](https://vercel.com/docs/environment-variables).

## Deployment steps

### 1. Choose the production domain

Import the repository and note the production domain Vercel assigns, or attach your own domain. Use that same origin consistently in `AUTH_URL` and the Google callback below.

If you do not know the domain until after an initial deployment, configure the final values afterward and redeploy before testing sign-in. A successful build alone does not establish that sign-in or the database is configured.

### 2. Create the database

Create a hosted **libSQL-compatible database in Turso** for this app's `@libsql/client` connection, and obtain its URL and a token with read/write permission. Put those values in `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.

Use the **Remote libSQL database** section of the [Turso setup guide](https://docs.turso.tech/sdk/ts/quickstart) and the [database token documentation](https://docs.turso.tech/cli/db/tokens/create). A read-only token cannot save messages or apply migrations. A local `file:` database is for development only; the app rejects it on Vercel.

### 3. Configure Google sign-in

In Google Cloud / Google Auth Platform, select or create a project, configure the app's branding and audience, and create an OAuth client:

| Google field | Value |
| --- | --- |
| Application type | **Web application** |
| Client name | A recognizable label such as `4Christ production` |
| Authorized redirect URI | `https://YOUR-DOMAIN/api/auth/callback/google` |

Copy the client ID and secret into the two `AUTH_GOOGLE_*` variables. The redirect URI must match the actual domain, protocol, and path exactly. `AUTH_URL` contains only the origin; the Google redirect URI includes `/api/auth/callback/google`.

Configure Google's audience settings for the people who should be able to sign in. Testing restrictions depend on the configured audience and requested scopes; basic Google sign-in has exceptions to the usual test-user restrictions. An OAuth testing setting is not a substitute for an application invite-only feature.

References: [Auth.js Google provider](https://authjs.dev/getting-started/providers/google), [Google OAuth setup](https://developers.google.com/identity/openid-connect/openid-connect), and [Google audience settings](https://support.google.com/cloud/answer/15549945).

### 4. Set the variables and apply database migrations

Add the environment variables above in Vercel. To initialize the same database locally, use Node.js 22, clone the repository, and run:

```sh
npm ci
```

Copy `.env.example` to `.env.local` and fill in the hosted database URL and token. Keep this file private. Then run:

```sh
npm run db:migrate
```

This command connects to whichever database is configured in `.env.local` or the shell environment. Confirm the target before running it. The runner records applied migrations, so rerunning it applies only pending migrations.

Migrations are not part of `npm run build` and do not run when a visitor opens the app. Apply them before using a new deployment that needs schema changes.

### 5. Deploy and verify the full flow

Deploy or redeploy after completing the configuration. Check all of the following with test content:

- [ ] Google sign-in returns to the production site successfully.
- [ ] Signing in with an email from `ADMIN_EMAILS` shows **Admin dashboard**.
- [ ] A second ordinary account cannot access the adviser inbox or admin endpoints.
- [ ] A named conversation saves and remains available after signing out and back in.
- [ ] An anonymous conversation reaches the care team without the member's account name, email, or ID.
- [ ] An approved adviser can take the conversation and reply; the member can read that reply.
- [ ] Closing, reopening, deletion, and team-role revocation work as expected.
- [ ] The main member and adviser flows are usable on a phone and with a keyboard.

Run this check on the actual hosted deployment as well as the automated local suite.

## Common setup problems

| Symptom | Check |
| --- | --- |
| Sign-in page says setup is incomplete | Add `AUTH_SECRET`, `AUTH_GOOGLE_ID`, and `AUTH_GOOGLE_SECRET`, then redeploy |
| Google returns `redirect_uri_mismatch` | Compare the exact callback domain and path with the authorized redirect URI in Google |
| Replies fail with `Invalid request origin` | Make `AUTH_URL` match the domain open in the browser; use the canonical domain and redeploy after changing it |
| Conversations or dashboard fail to load | Check the Turso URL/token, database permissions, and whether `npm run db:migrate` was run against that database; inspect Vercel runtime logs |
| Admin dashboard is missing | Sign in with the verified email configured in `ADMIN_EMAILS`; confirm the Production value and redeploy |
| Preview sign-in fails | Use a consistent preview origin, its registered Google callback, and separate Preview environment values |
| Build looks for the wrong files | Use repository root `./`, Next.js, `npm ci`, and `npm run build`; leave the output directory automatic |

## Improvement roadmap

These are proposed work items, not completed features. Priorities come from the current implementation and its limits.

| Priority | Work item | Why / definition of done |
| --- | --- | --- |
| First | Verify the production deployment | Complete the hosted Google/Turso flow above with a member and adviser. Local tests use generated sessions and cannot prove real OAuth or hosted connectivity works. |
| First | Conversation pagination and message loading | The API currently returns only the latest 100 threads and fetches every message for each one. Add cursor pagination and load message history when opening a thread so older conversations remain reachable and inbox responses stay small. |
| Next | Unread indicators and reply notifications | The app polls while the page is visible. Add read tracking and optional notifications that say a reply is available without including private message contents. |
| Next | Care-team workflow and abuse reporting | Add response targets, availability, direct reassignment, and a way for members to report inappropriate replies. Add member-abuse restrictions and make request quotas atomic under concurrent requests. Team-role disabling currently removes staff permissions; it is not a member ban. |
| Next | Admin activity history | Record who changed team permissions, assignments, or deleted a conversation. Keep message bodies and hidden member identity out of audit entries and application logs. |
| Before broader use | Operations and privacy lifecycle | Verify monitoring, error alerts, database recovery, and the team's response process. Define retention and account deletion/export behavior, with accurate privacy and support-expectation wording. Hosting backups may exist separately; verify recovery rather than assuming it works. |
| Ongoing | Automated release checks and browser testing | Add CI for type checking, builds, and integration tests; test real sign-in separately. Cover mobile layouts, keyboard navigation, focus behavior, and accessible status/error feedback. |

Suggested sequence: **working production deployment → reachable conversation history → unread indicators and notifications**, alongside audit and care-team process work.

## Local development and checks

Use Node.js **22** and npm. After `npm ci`, copy `.env.example` to `.env.local` and configure Google credentials. For local-only storage, use `TURSO_DATABASE_URL=file:local.db` and leave `TURSO_AUTH_TOKEN` empty. Set `AUTH_URL=http://localhost:3000` and register `http://localhost:3000/api/auth/callback/google` with the development OAuth client.

```sh
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. To validate code changes:

```sh
npm run typecheck
npm run build
npm test
```

Build before running `npm test`. The test runner starts a loopback-only production server on port 3101, migrates a disposable local database, and creates encrypted sessions with a temporary secret. It checks member isolation, anonymity, team permissions, assignment, replies, closure/deletion, validation, origin checks, and rejection of spoofed identity headers or forged cookies. No test-login route is included in the app.

Keep Preview separate from Production: use a test database, a different session secret, and its own OAuth configuration. Environment values and data are not copied automatically from the previous hosting service.

## Access, anonymity, and existing data

Members can read only their own conversations. All approved advisers and admins can read the shared care inbox; it is not limited to the assigned adviser. Admins can manage roles and all conversation controls. Emails in `ADMIN_EMAILS` are protected platform admins and cannot be removed through the dashboard.

Anonymous sharing hides account details from advisers and admins in the app, while the database still links the conversation to its signed-in owner. Details typed into a message can identify the member. Messages are not end-to-end encrypted. This service offers Christian support without guaranteed immediate replies or emergency monitoring.

The earlier ChatGPT Sites app and its database remain separate. This repository does not use Sites identity headers or Cloudflare D1. Existing messages, team overrides, and account IDs are not migrated; moving them later needs an explicit account-mapping and data-transfer process.

Additional reference: [Drizzle with Turso](https://orm.drizzle.team/docs/get-started/turso-new).
