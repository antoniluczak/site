# Git workflow

After every completed update, push the commits to GitHub and verify the remote branch.

Use Conventional Commits for all commits in this repository, for example `feat: add teaching materials` or `fix: preserve the pager during navigation`.

## Formatting

Use the repository's pinned Prettier and Ruff versions for every code change.
Follow .editorconfig, .prettierrc.json and ruff.toml. Use two spaces for web
files and four for Python. Keep one statement per line and separate logical
sections with blank lines. Preserve the dev:start and dev:end markers.

Follow the setup in README.md. Edit generated files through their generators.
Run npm run format and npm run format:check before committing.
