# Developer Notes

## Summary

This file is used to communicate important notes to developers.

## Package Updates

This project targets CommonJS NodeJS Javascript as shown in the `module` type specified in the [tsconfig.json](./tsconfig.json). This means that we cannot target PURELY ESM `npm` packages, which are becoming increasingly more common. This project includes packages where later versions have migrated to pure ESM, meaning we need to be careful when updating packages. These include:

- `camelcase` (from `v7.0.0`, [see here](https://github.com/sindresorhus/camelcase/releases/tag/v7.0.0)).
- `map-obj` (from `v5.0.0`, [see here](https://github.com/sindresorhus/map-obj/releases/tag/v5.0.0)).
- `node-fetch` (from `v3.0.0`, [see here](https://github.com/node-fetch/node-fetch/releases/tag/v3.0.0))

## Releasing

Publishing a GitHub release runs the [Publish NPM Package](./.github/workflows/publish.yml) workflow. The workflow doesn't publish to npm directly. It runs `npm stage publish`, which uploads the version to npm as a *staged* package that isn't public yet.

To release a version:

1. Set `version` in `package.json` (for example, `1.0.0-beta.26`) and merge it to `master`.
2. Create a GitHub release with a tag that matches the version (for example, `v1.0.0-beta.26`).
3. After the workflow passes, find the staged version and approve it. Approval asks for your npm 2FA code:

   ```bash
   npm stage list @adzerk/management-sdk
   npm stage approve <stage-id>
   ```

   To check the package before you approve it, use `npm stage download <stage-id>`. To discard it, use `npm stage reject <stage-id>`.

Notes:

- You need write access to `@adzerk/management-sdk` on npm, and 2FA on your npm account.
- The trusted publisher for this repository on npm must allow staged publishing (`--allow-stage-publish`).
- The workflow stages every version with the `latest` tag. A staged version's tag can't be changed; to change it, reject the staged version and run the workflow again.
