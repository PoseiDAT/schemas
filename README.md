# PoseiDAT schemas

The PoseiDAT initiative was created to create an open data format to exchange maritime sourced **scientific**, **technical** and **economic** activity data for fishing vessels.
This repository contains the core schemas for the PoseiDAT data interchange formats.
It is also an npm package. Use the package to create and validate PoseiDAT journals, entries and events.

## Documentation

The documentation is at [poseidat.org](https://poseidat.org/).
It explains the purpose of PoseiDAT, the journal and its entries, and the design principles.
It also has how-to guides for the npm package and a reference page for every schema.

## Development

This repository is setup to help develop and validate new and existing schemas for PoseiDAT.

If you want to get involved with developing the PoseiDAT schemas you can clone this repository.
You need Node.js v24.22.3. The version is pinned in `.nvmrc`, so `nvm use` or `fnm use` selects it.

```bash
git clone git@github.com:PoseiDAT/schemas.git
npm install
```

The schemas are in `src/schema`.
When you add a schema, export it in `src/schemas.ts`.
`npm run test` and `npm run build` generate `src/schema-types.ts` from the JSON schemas.
To update only the typings, run `npm run build:typings`.

Please be liberal in adding unit tests in the `test` folder for your schemas and data validation.
All the code and unit tests are written in TypeScript targeted for NodeJS.
To see the line based coverage, run `npm run test` and open `coverage/lcov-report/index.html` in a web browser.

### Documentation site

The documentation site is in `docs/`. It is a separate npm project.

```bash
npm run docs:install   # install the dependencies of the site
npm run docs:dev       # run the site on your machine
npm run docs:build     # build the site into docs/dist/
npm run docs:site      # build the site as the deployment does, into docs/site/
```

At start, `npm run docs:dev` generates the reference pages once.
After you change a schema, stop it and start it again.

`npm run docs:site` builds two variants of the site into `docs/site/`.
The latest release tag gives `/`, and the current branch gives `/next/`.
On the published site, only a new release changes `/`.
`/next/` follows `master`.

The build generates the reference pages from the schemas in `src/schema`.
The generated pages are not committed.
The notes for a schema are in `docs/schema-notes/`.
The example documents are in `docs/examples/`.
The hand-written pages are in `docs/src/content/docs/`.

The samples of the tutorials are in `docs/samples/`.
The docs tests run each sample with the built package of this repository in `lib/`.
Before you run `npm test` or `npm run typecheck` in `docs/`, run `npm ci` in the root of the repository.
The typecheck reads the types of the package in `lib/`.

The output on a tutorial page comes from a file in an `output/` folder in `docs/samples/`.
Do not change these files by hand. To record them again, run this command in `docs/`:

```bash
LESSON_RECORD=1 npm test
```

Record mode packs the package and installs it in an empty folder, as a reader does.
It needs network access.
If `src/` differs from the latest release tag, record mode stops with an error.
A reader gets Ajv 7, and this repository uses Ajv 8.
The tests replace `should` with `must` in both texts before they compare the output.

For maintainers: `npm ci && npm run build` inside `docs/` must always produce `docs/dist/` for the base path `/`, because the deployment builds the latest release tag that way.

### Branch strategy

All changes reach the `master` branch through a reviewed pull request.
Do not push to `master` directly.

### Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

### Releasing

GitHub Actions handles all releases (`.github/workflows/release.yml`).
Never publish from a laptop.

1. Merge pull requests with conventional commit titles into `master`
2. release-please opens or updates a release pull request with the version bump and changelog
3. Merging the release pull request creates the tag and GitHub release, and the release workflow runs `npm publish`

See [trusted publishing](https://docs.npmjs.com/trusted-publishers) for background.

One-time setup:

- npm: trusted publisher for this repository, workflow `release.yml` and environment `npm-publish`
- GitHub: the `npm-publish` environment, limited to `master`
- GitHub: an organization GitHub App with write access to contents, pull requests and issues on this repository
  - its client id as the `RELEASE_APP_CLIENT_ID` repository variable
  - its private key as the `RELEASE_APP_PRIVATE_KEY` repository secret

## Compliance

The shared supply-chain workflow of SpringTree gates this repository (`.github/workflows/compliance.yml`).
It runs four gates on every pull request and scans the full history every week:

| Gate         | Refuses                                                 |
| ------------ | ------------------------------------------------------- |
| `secrets`    | a credential committed anywhere in the scanned range    |
| `licences`   | a dependency whose licence is not on the allow-list     |
| `code`       | a code pattern the ruleset classes as a security defect |
| `quarantine` | a missing or incorrect package-cooldown window          |

Fix a red gate here, in this repository.
[`springtree-ci-workflows`](https://github.com/SpringTree/springtree-ci-workflows) documents what each gate does and which inputs it takes.

npm refuses packages younger than seven days (`min-release-age` in `.npmrc`).
That window is a management decision, not a local preference. Do not lower it here.

The gates do not run on a pull request from a fork, because that runs unreviewed code on the runners of the project.
A maintainer reviews such a change first and then pushes it to a branch of this repository.

### Before you push

```bash
git config core.hooksPath .githooks   # once per clone
brew install gitleaks                 # once per machine
```

The hook scans the commits that you are about to push.
Without gitleaks on your machine, the hook refuses the push.
The hook is feedback, not enforcement: `git push --no-verify` skips it, but CI still scans the same commits.
Skip it only in an emergency.

## Installation

Install the npm package by running the npm install command:

```bash
npm install @poseidat/schemas
```
