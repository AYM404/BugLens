# BugLens email codes with Supabase and Brevo

BugLens sends authentication requests to Supabase. Supabase generates and verifies each eight-digit email code and uses Brevo for delivery. The separate authenticator step uses a six-digit code from the user's app.

## Sender and delivery

Verify your actual sender in Brevo before enabling delivery. `YOUR_EMAIL@gmail.com` is a placeholder. Brevo may display a `@brevosend.com` address for Gmail senders. For a consistent From address, use a domain you control and authenticate it with Brevo. See [Brevo sender guidance](https://help.brevo.com/hc/en-us/articles/16045394674066-Troubleshooting-Domain-authentication).

Use [Supabase SMTP settings](https://supabase.com/dashboard/project/unpodhetajwwnnybgaay/auth/smtp) for the following values. Enter credentials only in that dashboard. Keep them out of GitHub, Vite, local environment files and support screenshots.

| Supabase field | Value |
| --- | --- |
| Sender name | BugLens |
| Sender email | The address verified in Brevo |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | The SMTP login shown in Brevo |
| Password | The Brevo SMTP key |

The SMTP login can differ from the sender address. See [Brevo SMTP settings](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP) and [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

## Email templates

After saving SMTP settings, open [Supabase email templates](https://supabase.com/dashboard/project/unpodhetajwwnnybgaay/auth/templates). Use each subject and HTML body below. Preserve the [Supabase token variable](https://supabase.com/docs/guides/auth/auth-email-templates) exactly. BugLens expects users to type or paste the code into the open dialog. A link alone will leave them without a code.

### Confirm sign up

Use **Confirm your BugLens account** as the subject.

```html
<h2>Confirm your BugLens account</h2>
<p>Enter this code in BugLens to confirm your new account.</p>
<p style="font-family:monospace;font-size:28px;letter-spacing:3px"><strong>{{ .Token }}</strong></p>
<p>Never share this code. If you did not request it, ignore this email.</p>
```

### Magic link or OTP

Use **Your BugLens sign-in code** as the subject.

```html
<h2>Your BugLens sign-in code</h2>
<p>Enter this code in BugLens to sign in.</p>
<p style="font-family:monospace;font-size:28px;letter-spacing:3px"><strong>{{ .Token }}</strong></p>
<p>Never share this code. If you did not request it, ignore this email.</p>
```

### Reset password

Use **Reset your BugLens password** as the subject.

```html
<h2>Reset your BugLens password</h2>
<p>Enter this code in BugLens to reset your password.</p>
<p style="font-family:monospace;font-size:28px;letter-spacing:3px"><strong>{{ .Token }}</strong></p>
<p>Never share this code. If you did not request it, ignore this email.</p>
```

## Check before release

- Keep Supabase email signups, email confirmation, magic links and email OTP enabled. Set the email OTP length to **8**. Enable authenticator app enrollment and verification.
- Use `https://buglens.aym9649.workers.dev/` as the Supabase Site URL. Allow both `https://buglens.aym9649.workers.dev/` and `https://aym404.github.io/BugLens/` under Authentication → URL Configuration → Redirect URLs. Confirm signup, Magic Link and Reset Password templates must each include `{{ .Token }}` for code entry. The Pages build reads the publishable key from `VITE_SUPABASE_ANON_KEY` in GitHub Actions. Visitors can inspect the built frontend.
- Use an inbox you control for signup. Confirm the email contains eight digits, paste them, enroll the authenticator and enter its six-digit code. Sign out and repeat sign-in with a new email code and authenticator code.
- Check that an incomplete code stays in the dialog. Wait for the resend timer, request a fresh code and use the latest email. Supabase rate limits can require a longer wait.
- Try password recovery with the same test account. Verify both codes, update the password and sign in again.
- If no email arrives, check Supabase Auth logs, Brevo transactional logs and spam. If only a link arrives, check the corresponding template. Browser tests simulate Supabase and cannot confirm delivery.
