# Cloudflare Pages deployment

The existing production project is [crickettclubmanager.pages.dev](https://crickettclubmanager.pages.dev/). The spelling (two consecutive t characters) is intentional.

The **Deploy Cloudflare Pages** workflow builds the current web app with its existing public Supabase configuration, runs the accounting regression tests, validates the public guide files, and uploads the Vite bundle to the project's current production branch. It checks the existing account, project name, hostname and Direct Upload configuration first. It never creates another project or changes database/authentication settings.

## One-time setup

1. Create a scoped Cloudflare API token with Account → Cloudflare Pages → Edit, restricted to the intended Cloudflare account.
2. In GitHub → Settings → Secrets and variables → Actions, create an environment named `production`, limit its deployment branches to `main`, and add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as environment secrets. Delete any repository-level copies.
3. Run **Actions → Deploy Cloudflare Pages → Run workflow**, selecting `main`. Subsequent pushes to `main` deploy automatically. The workflow fails if required secrets are missing or the target project does not match.
4. Confirm the workflow completes successfully and visit the production sign-in page and [/how-to-use](https://crickettclubmanager.pages.dev/how-to-use).

The public Supabase URL and publishable frontend key included in the workflow are the same values used by the deployed browser app. They are not privileged credentials. Never put a Cloudflare API token, service role key, database password, real player records or other private data in the repository or logs.

The workflow does not run Supabase migrations. Any changes to the existing database must be reviewed and applied separately. Previous Pages deployments remain available for rollback in the Cloudflare dashboard.

See [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) and [CI deployment documentation](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/).
