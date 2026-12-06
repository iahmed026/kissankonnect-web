# Supabase setup

1. Create a dedicated development Supabase project. Copy `.env.example` to `.env` in the workspace. Keep credentials in that local file.
2. In **Connect**, obtain a PostgreSQL connection string suitable for a long-running Node server. Use the session pooler if the development network is IPv4-only. Keep TLS certificate verification enabled. Enter the URL as `DATABASE_URL`. [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres)
3. Set `SUPABASE_URL` to the project URL and `SUPABASE_SERVICE_ROLE_KEY` to the project's server-only service-role key. These values are used by the Express application for private images, qualification scans and PDFs. Keep every secret out of variables beginning with `VITE_`.
4. Generate three independent random hexadecimal secrets and place them in `SESSION_SECRET`, `DATA_ENCRYPTION_KEY` and `CNIC_LOOKUP_KEY` respectively. Retain the encryption and lookup keys securely for the lifetime of existing accounts.

   ```powershell
   node -e "for(let i=0;i<3;i++) console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

5. Review and apply the SQL files from `supabase/migrations` in filename order to the development project, for example in the SQL Editor. The migrations create the private `kissan-private` image bucket and `kissan-documents` PDF bucket. Confirm both are private and have no broad object policies before uploading files.
6. Configure `GEMINI_API_KEY` and `GEMINI_MODEL` locally to enable the multimodal checks. Use a model that supports images and structured generation. With no valid credentials, listings remain as drafts. [Gemini image understanding](https://ai.google.dev/gemini-api/docs/image-understanding)
7. Install the Chromium runtime with `npm.cmd exec playwright install chromium` to enable server-side PDFs. From the project folder, provision your first administrator. Enter a password with at least nine characters through the masked prompt and clear the process environment after provisioning.

   ```powershell
   $pin = Read-Host 'Administrator password' -AsSecureString
   $env:KK_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $pin).Password
   try { npm.cmd run admin:provision }
   finally { Remove-Item Env:KK_ADMIN_PASSWORD }
   ```

8. Start `npm.cmd run dev`. Check `http://localhost:5173/api/health` for database connectivity. Register farmer, buyer and inspector accounts in development. Use separate browser contexts to check sign-in, pending inspector access and administrator approval. Review the matrix before testing features outside this implementation.

The migrations currently assume the role applying the migration also supplies the development connection. A restricted runtime role and its grants are pending. Preserve a tested backup before migrating existing environments.

