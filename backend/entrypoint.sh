#!/bin/sh
# Prepare the database and storage, then hand over to the server process.
set -e

python manage.py migrate --noinput
python manage.py createcachetable
python manage.py ensure_bucket
case "$SEED_DEMO_DATA" in
  [Tt]rue|1) python manage.py seed_demo ;;
esac

exec "$@"
