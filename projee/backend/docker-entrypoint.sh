#!/bin/sh
set -eu

python manage.py migrate --noinput
python bootstrap_db.py
python manage.py collectstatic --noinput

if [ -n "${DJANGO_SUPERUSER_USERNAME:-}" ] && [ -n "${DJANGO_SUPERUSER_PASSWORD:-}" ]; then
    python ensure_superuser.py
fi

exec "$@"
