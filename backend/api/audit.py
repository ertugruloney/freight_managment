import json

from django.utils import timezone

from .models import AuditLog


def request_actor(request):
    return {
        'user_id': str(request.headers.get('X-User-Id') or ''),
        'supplier_code': (request.headers.get('X-Supplier-Code') or '').strip().lower(),
        'is_admin': 1 if str(request.headers.get('X-Is-Admin', '')).lower() == 'true' else 0,
    }


def redact_sensitive(value):
    if isinstance(value, dict):
        return {
            key: ('***' if 'password' in str(key).lower() or 'şifre' in str(key).lower() else redact_sensitive(val))
            for key, val in value.items()
        }
    if isinstance(value, list):
        return [redact_sensitive(item) for item in value]
    return value


def json_dump(value):
    if value is None:
        return None
    return json.dumps(redact_sensitive(value), ensure_ascii=False, default=str)


def log_change(request, action, table_name, record_id=None, old_values=None, new_values=None, description=''):
    actor = request_actor(request)
    AuditLog.objects.create(
        created_at=timezone.now().isoformat(timespec='seconds'),
        user_id=actor['user_id'],
        supplier_code=actor['supplier_code'],
        is_admin=actor['is_admin'],
        action=action,
        table_name=table_name,
        record_id=str(record_id) if record_id is not None else None,
        old_values=json_dump(old_values),
        new_values=json_dump(new_values),
        description=description,
    )
