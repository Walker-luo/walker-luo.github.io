#!/usr/bin/env bash
#
# Serve the site with live reload.
set -eu

host="127.0.0.1"

help() {
  echo "Usage:"
  echo
  echo "   bash /path/to/run [options]"
  echo
  echo "Options:"
  echo "     -H, --host [HOST]    Host to bind to."
  echo "     -p, --production     Run Jekyll in 'production' mode."
  echo "     -h, --help           Print this help information."
}

while (($#)); do
  opt="$1"
  case $opt in
  -H | --host)
    host="${2:?Missing host after $opt}"
    shift 2
    ;;
  -p | --production)
    export JEKYLL_ENV=production
    shift
    ;;
  -h | --help)
    help
    exit 0
    ;;
  *)
    echo -e "> Unknown option: '$opt'\n"
    help
    exit 1
    ;;
  esac
done

cd "$(dirname "$0")/.."
source tools/ruby-env.sh

args=(serve --livereload --host "$host")
if [ -e /proc/1/cgroup ] && grep -q docker /proc/1/cgroup; then
  args+=(--force_polling)
fi

exec bundle exec jekyll "${args[@]}"
