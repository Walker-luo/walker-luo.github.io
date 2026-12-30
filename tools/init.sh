#!/usr/bin/env bash
# Set up this existing site without changing posts or Git history.
set -eu

case "${1:-}" in
  -h|--help)
    echo "Usage: bash tools/init.sh"
    echo "Install project-local Ruby dependencies and build the site."
    exit 0
    ;;
  "") ;;
  *) echo "Unknown option: $1" >&2; exit 1 ;;
esac

cd "$(dirname "$0")/.."
source tools/ruby-env.sh

bundle config set --local path vendor/bundle
bundle install
bundle exec jekyll build

echo "Ready. Start the preview with bash tools/run.sh"
