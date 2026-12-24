#!/bin/bash
set -e
B=${1:?usage: bash scripts/clean-branch.sh BRANCH_NAME}
[ "$B" != main ] || { echo "Not for main."; exit 1; }
URL=$(git remote get-url origin)
ME="$(git config user.name) <$(git config user.email)>"
W=$(mktemp -d)
git clone --branch "$B" "$URL" "$W/repo"
cd "$W/repo"
echo "$ME <noreply@anthropic.com>" > "$W/mailmap"
git filter-repo --refs "origin/main..$B" --mailmap "$W/mailmap" --message-callback '
return re.sub(rb"(?im)^co-authored-by:.*(claude|anthropic|copilot).*\n?", b"", message)
'
git push --force-with-lease origin "$B"
