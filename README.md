# PoseiDAT schemas

The PoseiDAT initiative was created to create an open data format to exchange maritime sourced **scientific**, **technical** and **economic** activity data for fishing vessels.
This repository contains the core schemas for the PoseiDAT data interchange formats.
It is also an npm package. Use the package to create and validate PoseiDAT journals, entries and events.

## Documentation

The documentation is at [poseidat.org](https://poseidat.org/).
It explains the purpose of PoseiDAT, the journal and its entries, and the design principles.
It also has how-to guides for the npm package and a reference page for every schema.
The part [Journal API](https://poseidat.org/journal-api/) gives the rules, the recommended HTTP interface, and the conformance samples for a service that stores PoseiDAT journals.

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
npm run docs:site      # build a preview of the published tree into docs/site/
```

At start, `npm run docs:dev` generates the reference pages once.
After you change a schema, stop it and start it again.
`npm run docs:dev` shows no version menu, because the development server has no `versions.json`.

`npm run docs:site` builds a preview of the published tree in `docs/site/`.
It uses the same publish script as the workflow.
The preview has `/`, an invented older version `/0.0/`, the folder of the current release line, and `/next/`.
The version menu works in the preview.
To view the preview, run one of these commands and open the address that it prints:

```bash
npx http-server docs/site
python3 -m http.server --directory docs/site 4321
```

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

#### How the site is published

The workflow `docs` (`.github/workflows/docs.yml`) publishes the site as commits on the branch `gh-pages`.
GitHub Pages serves that branch.

```text
gh-pages
├── index.html, tutorials/, ...   the latest release
├── 0.2/                          the last release of line 0.2
├── 0.1/                          the last release of line 0.1
├── next/                         the branch next
├── schema/                       the schema files of the latest release
├── schemas/                      a copy of schema/, see "The server behind poseidat.org"
├── versions.json                 the list that the version menu reads
└── .nojekyll                     tells Pages to serve the files unchanged
```

A merge into `next` writes `/next/` and `versions.json`.
A merge into `master` writes nothing, and neither does a prerelease.
A release writes the folder of its line and `versions.json`.
For example, 0.2.1 writes `/0.2/`.
If the release is in the highest line, it also writes `/`.
Thus `/` changes only on a release.
A release line keeps its folder. A new line adds a folder and leaves the older folders in place.
If a publication changes no file, the workflow makes no commit.

#### Set up the publication for the first time

Do these steps in this order. Do steps 1 and 2 before the first merge that brings the site to `master`.
After that merge, `docs/` on `master` holds only the source of the site.

1. Create the branch `gh-pages` with the content of the live site, and push it. The workflow does not create the branch.
2. On GitHub, open Settings, then Pages. Select "Deploy from a branch", the branch `gh-pages` and the folder `/ (root)`.
3. Merge into `master`, then push the branch `next`. The workflow writes `/next/`. The old site stays at `/`.
4. Merge the release pull request. The workflow replaces the old site at `/` with the new site. The release also publishes the npm package.

A tag without the docs project, such as `v0.1.0`, cannot be published.

#### The server behind poseidat.org

The domain `poseidat.org` does not point to GitHub Pages.
It points to an nginx server that gets each page from `poseidat.github.io/schemas/`.
Thus the Pages settings have no custom domain.

- The server reads `/schema/` from the folder `schemas/`. The `$id` URLs of the schemas start with `/schema/`, so a release also copies `schema/` to `schemas/`.
- The server does this for every path that starts with `/schema`. Do not give another page or file at the root of the site a name that starts with `schema`. The server cannot find it.
- A URL of a folder without a slash at the end redirects to `poseidat.github.io`. The styles of the site do not load there. Always write the slash in a link.

#### Contract for maintainers

The workflow builds a release from its tag, but with the scripts of `master`.
The tag gives only the site source.
Thus each release tag must keep this contract:

- In `docs/`, `npm ci && npm run build` writes the site into `docs/dist/`.
- The variable `DOCS_BASE` gives the base path. The default is `/`.
- The variable `DOCS_VERSION` gives the version text for the banner of a line folder.

The names `DOCS_BASE` and `DOCS_VERSION` cannot change after a release uses them.
The shape of `versions.json` cannot change either.
The workflow never builds the pages of an older line folder again, and their version menu reads that file.

#### Roll back a publication

Each publication is one commit on `gh-pages`.
To undo the newest commit, revert it and push:

```bash
git fetch origin
git switch gh-pages
git pull --ff-only origin gh-pages
git revert HEAD
git push origin gh-pages
```

To undo an older publication, work on the branch `gh-pages`.
Restore the files of the publication from a good commit, and commit the result.
A good commit is a commit on `gh-pages` before the publication that you undo.
A restore also undoes each later publication that changed the same files.
For `/next/`, run:

```bash
git fetch origin
git switch gh-pages
git pull --ff-only origin gh-pages
git restore --source=<commit> --staged --worktree -- next
git commit -m "roll back next to <commit>"
git push origin gh-pages
```

This command also deletes the pages that did not exist in that commit.

A release writes the folder of its line and `versions.json`.
A release in the highest line also writes the root entries of the site.
The root entries are all top-level entries of the branch, except `next`, the line folders, `versions.json`, `CNAME` and `.nojekyll`.
To roll back a release, restore all the files that it wrote.
If the good commit does not have a root entry, delete that entry.
For the newest release, one command does all of this:

```bash
git fetch origin
git switch gh-pages
git pull --ff-only origin gh-pages
git restore --source=<commit> --staged --worktree -- . ':(exclude)next' ':(exclude)CNAME' ':(exclude).nojekyll'
git commit -m "roll back the release to <commit>"
git push origin gh-pages
```

This command sets everything except `next`, `CNAME` and `.nojekyll` to the state of the good commit.
It deletes each entry that the good commit does not have.
It also sets every line folder and `versions.json` back to the good commit.
For a rollback of the newest release, this is the correct result.

A patch release of an older line writes no root entry.
To roll it back, restore only its line folder and `versions.json`.
For example, for a release of line 0.1, run:

```bash
git fetch origin
git switch gh-pages
git pull --ff-only origin gh-pages
git restore --source=<commit> --staged --worktree -- 0.1 versions.json
git commit -m "roll back 0.1 to <commit>"
git push origin gh-pages
```

The next merge or the next release overwrites a rollback.
Thus also correct the cause in `next` or `master`.

#### Publish again

To publish a target again, start the workflow `docs` by hand.
The target is `next` or a release tag such as `v0.2.1`.
On GitHub, open Actions, select `docs`, and select "Run workflow".
To start it from the command line, run:

```bash
gh workflow run docs.yml -f target=v0.2.1
```

### Branch strategy

There are two long-lived branches:

| Branch   | Contains                                     | npm dist-tag | Documentation |
| -------- | -------------------------------------------- | ------------ | ------------- |
| `master` | the released version, and fixes for it       | `latest`     | `/`           |
| `next`   | planned schema changes for the next release  | `next`       | `/next/`      |

All changes reach these branches through a reviewed pull request.
Do not push to them directly.

Schemas on `next` can change at any time, without backwards compatibility.
To try them, install the prerelease:

```bash
npm install @poseidat/schemas@next
```

### Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

### Releasing

GitHub Actions handles all releases (`.github/workflows/release.yml`).
Never publish from a laptop.

1. Merge pull requests with conventional commit titles into `master`
2. release-please opens or updates a release pull request with the version bump and changelog
3. Merging the release pull request creates the tag and GitHub release, and the release workflow runs `npm publish`

Before version 1.0.0, a breaking change raises the minor version: 0.2.1 becomes 0.3.0.

#### Prereleases on next

The branch `next` works the same way, with its own `release-please-config.next.json` and `.release-please-manifest.next.json`.
A release from `next` is a prerelease such as `0.3.0-next.0`.
It has no entry in `CHANGELOG.md`. Its notes are in the GitHub release.

#### Release the content of next

1. Open a pull request from `next` to `master` and squash it.
   The changelog gets only the title of this pull request.
   To list each change, put this in the description of the pull request, with one conventional commit per line and an empty line between them:

   ```text
   BEGIN_COMMIT_OVERRIDE
   feat(scale)!: first change

   feat: second change
   END_COMMIT_OVERRIDE
   ```

   Only the first entry can have a `!`. For another breaking change, add a line that starts with `BREAKING CHANGE:` below its entry, after an empty line.

2. Merge the release pull request on `master`.
3. Bring `next` up to date with `master`, as described below.

#### Bring next up to date with master

Do this after every release on `master`.
Without it, `next` continues with an old version number.

1. Make a branch from `next` and merge `master` into it: `git merge origin/master`.
   On a conflict in `package.json` or `package-lock.json`, take the version of `master`.
2. If the released version is equal to or higher than the version in `.release-please-manifest.next.json`, set that file to the released version.
   For example, `0.3.0` is higher than `0.3.0-next.3`.
3. Open a pull request to `next` and merge it with a merge commit. Do not squash it, because release-please looks for the release commit of `master` in the history of `next`.

See [trusted publishing](https://docs.npmjs.com/trusted-publishers) for background.

One-time setup:

- npm: trusted publisher for this repository, workflow `release.yml` and environment `npm-publish`
- GitHub: the `npm-publish` environment, limited to `master` and `next`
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
