# 4Christ

A Christian support platform with named or anonymous sharing, private conversations, an approved adviser inbox, and an admin dashboard. This repository is the standalone **Next.js version for Vercel**. It uses **Google sign-in through Auth.js** and a **Turso/libSQL database**.

## Deploy to Vercel

1. Import `skorches/4christ` into Vercel. Use the repository root as the root directory and **Next.js** as the framework. The build and install commands are already configured in `vercel.json`.
2. Create a hosted [Turso database](https://docs.turso.tech/sdk/ts/quickstart) and get its database URL and auth token.
3. Create a Google OAuth **Web application** client. Add `https://YOUR-DOMAIN/api/auth/callback/google` as an authorized redirect URI. Use your actual production domain, including `.vercel.app` if applicable. Google test-mode apps also require approved test users until published.
4. Set these **server-side environment variables** in Vercel:

   | Variable | Value |
   | --- | --- |
   | `AUTH_SECRET` | A random secret of at least 32 characters |
   | `AUTH_GOOGLE_ID` | Google OAuth client ID |
   | `AUTH_GOOGLE_SECRET` | Google OAuth client secret |
   | `AUTH_URL` | Your full production origin, such as `https://YOUR-PROJECT.vercel.app` |
   | `TURSO_DATABASE_URL` | Your hosted database URL |
   | `TURSO_AUTH_TOKEN` | Your database auth token |
   | `ADMIN_EMAILS` | Your verified Google sign-in email |
   | `ADVISER_EMAILS` | Optional comma-separated adviser emails |

   Generate `AUTH_SECRET` locally with:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

5. Apply the database migrations once. Locally, run `npm ci`, copy `.env.example` to `.env.local`, fill in the same database values, and run `npm run db:migrate`. This creates the tables in the configured hosted database. The migration runner records applied migrations and can be rerun safely. Migrations are intentionally separate from request handling and preview builds.
6. Deploy or redeploy the Vercel project after configuring the variables. Sign in with the Google email configured in `ADMIN_EMAILS` and open **Admin dashboard**. You can approve additional advisers and admins there.

Never commit `.env.local`, database tokens, OAuth secrets, or live conversations. Environment variables are not transferred from the previous hosting service automatically. Google sign-in and a new database must be configured before private conversations will work.

Vercel previews should use a separate test database and Google OAuth client with their own registered callback URL. Do not share the production database or sessions with untrusted preview branches.

## Local development

Use Node.js **22** and npm:

```sh
npm ci
```

Copy `.env.example` to `.env.local`. For a local-only database, set `TURSO_DATABASE_URL=file:local.db` and leave `TURSO_AUTH_TOKEN` empty. Set `AUTH_URL=http://localhost:3000`, configure the Google credentials, and register `http://localhost:3000/api/auth/callback/google` as an additional redirect URI.

```sh
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. Local database files are ignored by Git. On Vercel the app requires a hosted database; ephemeral local files are deliberately rejected.

## Checks

```sh
npm run typecheck
npm run build
npm test
```

The integration suite starts a loopback-only production server, migrates a disposable local database, and tests ownership, anonymity, admin grants/revocation, assignment, replies, closure, deletion, and origin checks. It also confirms that spoofed identity headers and forged session cookies cannot authenticate. Tests generate encrypted session cookies with a temporary random secret; there is no test-login route or production authentication bypass. Real Google OAuth must be verified after supplying the deployment credentials.

## Access and privacy

- Members see only their own conversations.
- Advisers read a shared inbox and normally take a conversation before replying.
- Admins manage team roles and all conversation controls. Emails in `ADMIN_EMAILS` are protected platform administrators and cannot be removed through the dashboard.
- Team permissions are checked server-side on every request. Only verified Google email addresses can sign in.
- Anonymous sharing hides account names, emails and account IDs from advisers and admins; the platform still links the conversation to its owner's account.
- Messages are stored in the configured database. They are not end-to-end encrypted. This is Christian support, with no guaranteed reply time or emergency monitoring.

## Previous hosting

The previous ChatGPT Sites deployment remains separate. This repository has no dependency on Sites identity headers, Cloudflare Workers, or D1 bindings. Existing production messages, team overrides and account identifiers are **not migrated**. Google account IDs differ from Sites account IDs, so any later data transfer needs a deliberate account-mapping process.

References: [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), [Auth.js Google configuration](https://authjs.dev/getting-started/providers/google), [Auth.js deployment](https://authjs.dev/getting-started/deployment), [Drizzle with Turso](https://orm.drizzle.team/docs/get-started/turso-new).
