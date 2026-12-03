# Releasing Red Dragon

Releases are automated by `.github/workflows/release.yml`. Pushing a `v*` tag builds,
waits for approval, publishes to the VS Code Marketplace and creates a GitHub Release.
Commits and pushes to `main` never publish anything on their own.

## Release steps

1. Make sure `main` is up to date and CI is green.
2. Bump `version` in `package.json` (semver; theme tweaks are patch releases).
3. Add a `## [x.y.z] - YYYY-MM-DD` section at the top of `CHANGELOG.md`. The workflow
   uses that section as the GitHub Release notes and fails if it is missing.
4. Commit (`Release x.y.z`) and push to `main`.
5. Tag and push the tag:
   ```sh
   git tag -a vX.Y.Z -m "Release X.Y.Z"
   git push origin vX.Y.Z
   ```
6. In GitHub, open the **Actions** tab, then the **Release** run, and approve the
   `marketplace` environment. This is the step that publishes.
7. Verify: `npx @vscode/vsce show AlbertoVelandia.red-dragon` should list the new
   version after the Marketplace finishes validating (a few minutes, occasionally an hour).

A version number cannot be reused. If a release is bad, fix forward with a new version.
The tag must equal `v` + the `package.json` version or the workflow fails before publishing.

## What the workflow checks

`npm run typecheck` and `npm run check` (see `scripts/check.ts`): the theme parses,
overlay backgrounds are translucent, all 16 terminal colors exist, list-row text
meets contrast, and the version has a changelog entry. Run both locally before pushing.

## Secrets and setup

- Secret `VSCE_PAT` lives in the GitHub environment **marketplace** (Settings,
  Environments), which also requires a reviewer.
- The token is an Azure DevOps Personal Access Token with **Organization: All accessible
  organizations** and scope **Marketplace, Manage**. It expires after at most one year.
  An expired or wrongly scoped token fails the publish step with a 401. To renew, create a
  new PAT with the same settings and replace the secret.

## README images

The Marketplace page loads README images from GitHub (`raw.githubusercontent.com`, `HEAD`),
not from the package. Pushing a new `screenshot.png` to `main` updates the page without a release.

## Local development

- The installed copy is a symlink: `~/.vscode/extensions/red-dragon` points at this repo,
  and `~/.vscode/extensions/extensions.json` needs an entry for `albertovelandia.red-dragon`
  with that location. Edit `themes/Red Dragon-color-theme.json` and save; the theme updates live.
- Quit VS Code fully (Cmd+Q) before editing `extensions.json`, because VS Code rewrites it.
- To test the real package: `npx @vscode/vsce package`, then remove the symlink and run
  `code --install-extension red-dragon-x.y.z.vsix`.
- The preview screenshot was a window capture (`Cmd+Shift+4`, Space) of `dragon.ts` from a
  throwaway demo project, with rounded corners and a transparent background.

## Notes for agents

- Do not run `vsce publish` locally. Publishing happens only through the tag workflow.
- Do not push tags or commits to `origin` without the owner asking.
- Only bump the version when the owner asks for a release; ordinary commits do not bump it.
- Keep commits to one concern each. Git author email is `albertovelandia@me.com` (set globally).
