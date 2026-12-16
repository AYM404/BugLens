# BugLens setup and deployment

React, Vite, CodeMirror and browser workers power the app. Runtime assets include WebAssembly compilers, Pyodide and SQLite. Supabase Auth handles optional accounts. Neither submission history nor source code is synced. Anyone sharing the browser profile can access its saved practice history.

## Run locally

Install Node.js 24.5 or newer. From the repository root run

```sh
npm ci
npm run dev
```

Open [localhost](http://localhost:3000/). The root `index.html` is the Vite entry point. To serve the production files locally, run `npm run offline` and then `npm run preview -- --port 4173`. Open [the preview](http://localhost:4173/). The generated `dist/index.html` is the static web entry. Keep the entire `dist` folder together.

For a self-contained guest copy, open the generated `BugLens.html`. This file embeds the runtime assets and uses no CDN. Keep backups of local profiles when changing host, port or file path.

## Optional accounts

See the [Brevo setup and email code templates](./email-otp.md) for signup, sign-in and password recovery.

1. For GitHub Pages, set the repository Actions secret `VITE_SUPABASE_ANON_KEY` to the browser publishable key. The Pages workflow supplies the project URL. Keep the placeholders in [public/buglens-auth.js](../public/buglens-auth.js) so the app uses the build settings. The published site exposes the publishable key to visitors. The default `AFTER_LOGIN_URL` is `./` because the workspace shares the same page. Missing configuration leaves guest access available.
2. Alternatively, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in an ignored local environment file or in the build environment. These values also configure the single-file download. Set `VITE_PRIVACY_EMAIL` to the operator's public contact. Never commit environment files with values, database credentials, management tokens, service keys or SMTP credentials. Everything in the frontend is public.
3. In Supabase Auth enable email registration, email confirmation and authenticator app enrollment and verification. Set email codes to eight digits. Authenticator apps use six digits. Include `{{ .Token }}` in the **Confirm signup**, **Magic Link** and **Reset password** email bodies. Use a short expiry and configure server-side rate limits. The resend timer only applies to the UI. Review leaked-password protection and abuse controls before opening registration.
4. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) with a verified sender for delivery beyond the Supabase project team. Check sender DNS and delivery with an authorized test inbox. See [email templates](https://supabase.com/docs/guides/auth/auth-email-templates).
5. Under Authentication → URL Configuration, set Site URL to `https://buglens.aym9649.workers.dev/`. Allow both production URLs with trailing slashes, including `https://aym404.github.io/BugLens/`. Add only the exact localhost addresses needed for development. Update these values after a rename or domain change.

The web app loads the integrity-checked Supabase v2 SDK from jsDelivr when the account dialog opens or a saved session is restored, then the local configuration script. The bundled SDK provides a fallback. Refresh the integrity digest in `src/auth.js` when upgrading the reviewed CDN release. Guest startup does not load the remote SDK.

### Verification and permissions

Sign up with a nickname, email and password. Confirm the email code, scan the private setup QR code with an authenticator app and enter the app code. On later sign-ins use the password, email code and a fresh authenticator code. Password recovery also requires the authenticator. Keep access to your authenticator and establish a verified operator recovery procedure before enrolling users.

An email code alone does not establish native MFA. BugLens ends the initial password session and uses Supabase's authenticator challenge. The app checks for `aal2` before showing an account. Supabase can issue lower-assurance tokens before this step. Never rely on client controls alone. No application tables are required. For any future exposed table, enable Row Level Security, restrict grants, and require both verified ownership and `aal2` in database policies. Never authorize by display name. See [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa) and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

After MFA, BugLens saves session tokens in tab-scoped session storage. Reloading checks the session with Supabase and reads the current user and display name. Sign-out and expiry clear the saved session. An offline reload falls back to guest mode. History remains local and shared by users of this browser profile. Remember me stores an email locally for up to 30 days. Signing out clears that preference. The app does not save passwords, verification codes or authenticator setup keys. A checkbox cannot establish verified parental consent. Restrict student enrollment until the operator has verified the required permissions, retention rules and account request process.

## Verify and publish

```sh
npm run lint
npm test
npm run offline
npx playwright install chromium
npx playwright test --workers=2 --timeout=60000
```

The browser tests use isolated account responses. Before release, verify real sign-up, email delivery, rejection of wrong codes, MFA enrollment, sign-in, recovery and sign-out using a designated test account.

## Deploy both sites

[Cloudflare Workers](https://buglens.aym9649.workers.dev/) is primary. [GitHub Pages](https://aym404.github.io/BugLens/) is a permanent mirror. Push to `main` once. Use the existing [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) connection and the existing Pages workflow.

1. In Cloudflare, open **Workers & Pages → buglens → Settings → Builds**. Check the connected repository is `AYM404/BugLens`. If absent, connect that repository to this Worker. Set the production branch to `main` and enable automatic production deployments. Use the repository root, Node 24.5 or newer (`NODE_VERSION=24.14.0`), build command `npm run build` and deploy command `npx wrangler deploy`. Use the checked-in [Wrangler config](../wrangler.jsonc). Remove any dashboard deploy-command override such as `--assets` pointing to a different directory.
2. Under **Build variables and secrets**, set `BUGLENS_BASE_PATH=/` (the default), `VITE_SUPABASE_URL=https://unpodhetajwwnnybgaay.supabase.co` and `VITE_SUPABASE_ANON_KEY` to the project's publishable browser key. Keep credentials out of source. These are build inputs. The Worker needs no database or SMTP bindings. When the primary build lacks auth config it can load the Pages build's public-only `public-config.json` on demand, restricted to this Supabase project. Configure both builds for independent sign-in.
3. Check **Deployments** for the same commit as GitHub, redeploy after changing build settings, and check the production URL. The app uses relative runtime URLs and hash routes such as `#practice` and `#code-review`, so a refresh loads the same index on either host. The API serves only public Codeforces requests with credential-free HTTPS from both sites. The offline ZIP exceeds the [Workers asset limit](https://developers.cloudflare.com/workers/platform/limits/) and downloads from Pages.
4. To change which site is primary, switch the GitHub About link, README entry links and Supabase Site URL. Keep both allowed redirects and builds. Hosting addresses are centralized in [deployment.js](../src/deployment.js). The shared handler in [api.js](../api.js) accepts standard Fetch requests and is also used by Vite.

Keep **Settings → Pages → Source** set to **GitHub Actions**. The [workflow](../.github/workflows/check.yml) runs checks on pull requests and builds from the root of `main`. A push to `main` or a manual workflow run on that branch publishes the contents of `dist` at the project root. That build sets `BUGLENS_BASE_PATH=/BugLens/` and runs `npm run offline`. Do not deploy the repository root.

## Move saved work between sites

Each site has separate browser storage. Signing in uses the same Supabase account but does not sync practice data.

1. On the original site, save reviews, download unsaved editor files separately and exit any temporary preview. Open **Settings → Privacy & data → Download all saved data**. Keep this JSON private. It may include saved source, notes and a remembered email address.
2. On the destination, back up existing work first. Open **Privacy & data → Restore BugLens backup**. Choose your own `BugLens-data.json` (up to 128 MiB) and select **Restore saved profiles**. You can copy a future automatic deletion date into an empty workspace. Otherwise the destination retention policy applies.
3. Verify submissions, practice, saved code, goals and notes after reloading. Switch profiles in Settings if needed. A changed profile with the same ID becomes a separate copy. Reimporting the same snapshot skips it. No data is erased on the original site.
4. Sign in again on the destination. Supabase keeps your account and authenticator. Browser sessions, remembered sign-in details and legacy caches are not restored. Keep your original backup until you have checked the new workspace.

The application code uses the [MIT license](../LICENSE). See [third-party notices](../licenses/) for bundled components and [assumptions](../ASSUMPTIONS.md) for the review and import rules. Verify the provenance of supplied artwork and runtime redistribution rights before publication.
