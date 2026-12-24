# Cloudflare Pages deployment

The web app can be hosted on the Cloudflare Pages free tier. Its current MVP stores data locally in the browser; hosting does not add accounts, a database, or cross-device synchronization.

## Choose a deployment method

This repository's **Deploy Cloudflare Pages** GitHub Actions workflow uses Cloudflare's Direct Upload method. It creates the `cricketclubmanager` Pages project if it does not already exist, then uploads the tested Vite bundle to the project. It refuses to deploy to an existing Git-connected project, or to a project with a production branch other than `main`.

If you have already configured a native Cloudflare Pages Git integration, use that integration instead. Do not configure both methods. A Direct Upload project cannot later be converted to a native Git-integrated project; create a new project if you choose to migrate.

## One-time configuration for GitHub Actions

1. In your Cloudflare dashboard, open **My Profile > API Tokens** and create a custom token:
   - Permission: Account > Cloudflare Pages > Edit.
   - Account resources: include only your intended Cloudflare account.
   - Do not use a Global API Key or give broader permissions.
2. In this repository, open **Settings > Secrets and variables > Actions**, then create these two **repository secrets**:
   - `CLOUDFLARE_API_TOKEN`: the scoped token from Cloudflare.
   - `CLOUDFLARE_ACCOUNT_ID`: the intended Cloudflare account ID.
3. After merging the workflow, open **Actions > Deploy Cloudflare Pages > Run workflow**, on the `main` branch. The workflow also runs on subsequent pushes to `main`.
4. Verify the successful workflow, then open Workers & Pages in Cloudflare and check the production deployment URL. The expected hostname is `cricketclubmanager.pages.dev`, but Cloudflare may assign a suffix if that name is already taken.

The build uses Node.js 24 (matching repository CI), `npm ci`, `npm test` and `npm run build`; Wrangler deploys only the generated `dist/` directory. The workflow skips pushes when secrets have not been configured. Manual runs fail with a configuration message if either secret is missing.

Never put API credentials in source files, pull requests, chat messages or build logs.

## Custom domain (optional)

The domain is separate from hosting. After domain registration is completed, add it to the same Cloudflare account, set the nameservers supplied by Cloudflare at the registrar, and add the domain under the Pages project's **Custom domains**. Wait for DNS and HTTPS activation, then verify the site opens on the desired domain.

## References

- [Deploy Pages with continuous integration](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)
- [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)
- [Custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)
