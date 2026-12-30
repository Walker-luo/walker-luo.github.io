# Keep the user's Ruby if configured. macOS ships an older system Ruby.
if [[ "$(command -v ruby || true)" == /usr/bin/ruby && "$OSTYPE" == darwin* ]]; then
  for prefix in /opt/homebrew /usr/local; do
    if [[ -x "$prefix/opt/ruby@3.3/bin/ruby" ]]; then
      export PATH="$prefix/opt/ruby@3.3/bin:$PATH"
      break
    fi
  done
fi

if ! ruby -e 'exit Gem::Requirement.new("~> 3.1").satisfied_by?(Gem.ruby_version)' 2>/dev/null ||
   ! command -v bundle >/dev/null; then
  echo "Please install Ruby 3.x (3.1 or newer) and Bundler, then check your PATH." >&2
  exit 1
fi
