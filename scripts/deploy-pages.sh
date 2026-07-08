#!/usr/bin/env bash
# Build for GitHub Pages and publish dist/ to the gh-pages branch.
set -euo pipefail
cd "$(dirname "$0")/.."

TALLY_BASE=/tally/ npm run build
touch dist/.nojekyll

git rev-parse --verify origin >/dev/null 2>&1 || true
REMOTE=$(git remote get-url origin)

cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="tally-deploy" -c user.email="willbusiness055@gmail.com" \
  commit -q -m "deploy $(date -u +%Y-%m-%dT%H:%M:%SZ)"
git push -f "$REMOTE" gh-pages
cd ..
rm -rf dist/.git

# Ensure Pages serves the gh-pages branch (idempotent).
gh api "repos/{owner}/tally/pages" -X POST \
  -f "source[branch]=gh-pages" -f "source[path]=/" 2>/dev/null \
  || gh api "repos/{owner}/tally/pages" -X PUT \
       -f "source[branch]=gh-pages" -f "source[path]=/" >/dev/null 2>&1 \
  || true

echo "Deployed. App: https://$(gh api user -q .login).github.io/tally/"
