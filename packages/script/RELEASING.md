# Releasing @logbeam/script

Not shipped in the package. The package is published by `.github/workflows/release-script.yml` when a `script-v<version>` tag is pushed.

## One-time setup

1. Create the `logbeam` organization on npmjs.com (the package is `@logbeam/script`).
2. Create a granular access token that can publish to `@logbeam`, and add it to the repository as the `NPM_TOKEN` secret.

## Each release

1. Update `version` in `packages/script/package.json` ([semver](https://semver.org); while 0.x, breaking changes bump the minor version).
2. Add the changes to `packages/script/CHANGELOG.md`.
3. Merge to `main`, then tag that commit and push the tag:

   ```sh
   git tag script-v0.1.0 && git push origin script-v0.1.0
   ```

The workflow checks that the tag matches the version, runs the tests and the package check, and publishes with provenance.

## Checking a release locally

`pnpm --filter @logbeam/script build` builds `dist/` and runs `scripts/check-package.mjs`, which packs the package the way it would be published and loads it from a scratch project (ESM, CommonJS and TypeScript with Node16 resolution). `pnpm publish --dry-run --no-git-checks` in `packages/script` shows the exact file list without publishing.

The script-tag build (`dist/script.js`) is the same file the CDN serves; deploying it to the CDN is separate from npm.
