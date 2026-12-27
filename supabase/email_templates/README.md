# Branded Email Templates (Supabase Auth)

These HTML templates customize the signup verification and magic-link emails sent through **Supabase Auth** so users receive clean, branded messages from **CineVerse Cinema** instead of Supabase's default plain template.

> Replace `CINEVERSE CINEMA` if you choose another **original** brand name. Do not use third-party trademarks (such as Netflix) or copy third-party sender addresses.

---

## 1. Enable Custom SMTP (So Emails Come From Your Own Sender)

1. Open **Supabase Dashboard** → **Project Settings** → **Authentication** → **SMTP Settings**.
2. Toggle **Enable Custom SMTP**.
3. Choose a provider:
   - **Resend / Brevo / Postmark** *(recommended for custom domains like `noreply@yourdomain.com`)*
   - **Gmail SMTP (academic demo)**:
     - Host: `smtp.gmail.com`
     - Port: `465` (SSL)
     - Username: your Gmail address
     - Password: a **Google App Password** *(never your regular Gmail password, and never paste secrets into Git or chat)*
     - Sender Name: `CineVerse Cinema`
     - Sender Email: your Gmail / custom domain address
4. Save settings.

---

## 2. Paste the HTML Email Templates

1. Open **Supabase Dashboard** → **Authentication** → **Email Templates**.
2. Select **Confirm signup**:
   - **Subject:** `You're almost there! Confirm your CineVerse Cinema account`
   - **Body:** paste the contents of `confirm_signup.html`.
3. Select **Magic Link**:
   - **Subject:** `Your CineVerse Cinema sign-in link`
   - **Body:** paste the contents of `magic_link.html`.
4. Save each template.

Supabase automatically replaces:
- `{{ .ConfirmationURL }}` — the real verification / sign-in link
- `{{ .Email }}` — the recipient's email address
- `{{ .SiteURL }}` — your configured Site URL (**Authentication → URL Configuration**)

---

## 3. Configure Site URL & Redirect URLs

In **Supabase Dashboard** → **Authentication** → **URL Configuration**:
- Set **Site URL** to your production domain (or `http://localhost:5173` during local development).
- Add both `http://localhost:5173/**` and your deployed URL to **Redirect URLs**.
