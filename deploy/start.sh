#!/bin/sh
# Nginx on the public port, gunicorn behind it. If either stops, the health check fails
# and the host restarts the container.
set -e
sed "s/__PORT__/$PORT/" /etc/nginx/single.conf > /tmp/nginx.conf
nginx -c /tmp/nginx.conf -e /dev/stderr
exec gunicorn config.wsgi:application --bind 127.0.0.1:8000 \
  --workers 2 --threads 4 --worker-tmp-dir /dev/shm --no-control-socket --access-logfile -
