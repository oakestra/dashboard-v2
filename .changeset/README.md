# Changesets

Run `pnpm changeset` for any change to `@oakestra/dashboard-sdk`, `@oakestra/ui`,
`@oakestra/api` or `@oakestra/eslint-config`.

To release, open a PR that runs `pnpm version-packages`. It turns the pending changesets into new
versions and changelog entries and updates the version constants in the SDK. Merging that PR
makes `.github/workflows/release-packages.yml` publish the packages to GitHub Packages (and to
npmjs.com once `PUBLISH_TO_NPMJS` is set).

The four packages are a `fixed` group: they always share one version, so addon authors only
need to know one number.

For prereleases (say, before an SDK minor or major that affects addons), run
`pnpm changeset pre enter beta` (or `rc`) and commit `.changeset/pre.json`. Release PRs then
produce `0.3.0-beta.0`, `-beta.1`, ..., published under the `beta` dist-tag. `pnpm changeset pre
exit` makes the next release PR the stable release under `latest`. Don't name it `canary`, that
tag belongs to the snapshots published from `main`. In pre mode those look like
`0.3.0-beta.1.canary.42` and sort between `beta.1` and `beta.2`.
