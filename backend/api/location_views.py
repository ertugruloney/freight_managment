from django.db import connection
from django.views.decorators.csrf import csrf_exempt

from .models import DestinationDefault, Lokasyon
from .orm_utils import row_to_dict, rows_to_dicts
from .responses import api_response, method_not_allowed, parse_json_body


def ensure_table():
    if Lokasyon._meta.db_table not in connection.introspection.table_names():
        with connection.schema_editor() as schema_editor:
            schema_editor.create_model(Lokasyon)
    existing = set(Lokasyon.objects.values_list('destinasyon', 'ulke'))
    source = DestinationDefault.objects.values_list('destinasyon', 'ulke').distinct()
    for destinasyon, ulke in source:
        key = ((destinasyon or '').strip(), (ulke or '').strip())
        if key[0] and key[1] and key not in existing:
            Lokasyon.objects.create(destinasyon=key[0], ulke=key[1])
            existing.add(key)


def values(body):
    destinasyon = (body.get('destinasyon') or '').strip()
    ulke = (body.get('ulke') or '').strip()
    if not destinasyon or not ulke:
        raise ValueError('Destinasyon ve ülke zorunludur.')
    return destinasyon, ulke


@csrf_exempt
def locations_collection(request):
    try:
        ensure_table()
        if request.method == 'GET':
            return api_response(True, 'Destinasyonlar çekildi', rows_to_dicts(Lokasyon.objects.order_by('destinasyon', 'ulke')))
        if request.method == 'POST':
            destinasyon, ulke = values(parse_json_body(request))
            if Lokasyon.objects.filter(destinasyon=destinasyon, ulke=ulke).exists():
                return api_response(False, 'Bu destinasyon ve ülke zaten kayıtlı.', status=400)
            row = Lokasyon.objects.create(destinasyon=destinasyon, ulke=ulke)
            return api_response(True, 'Destinasyon eklendi', row_to_dict(row))
        return method_not_allowed()
    except ValueError as exc:
        return api_response(False, str(exc), status=400)
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def location_detail(request, record_id):
    try:
        ensure_table()
        row = Lokasyon.objects.filter(id=record_id).first()
        if not row:
            return api_response(False, 'Destinasyon bulunamadı', status=404)
        if request.method == 'PUT':
            destinasyon, ulke = values(parse_json_body(request))
            duplicate = Lokasyon.objects.filter(destinasyon=destinasyon, ulke=ulke).exclude(id=record_id).exists()
            if duplicate:
                return api_response(False, 'Bu destinasyon ve ülke zaten kayıtlı.', status=400)
            row.destinasyon, row.ulke = destinasyon, ulke
            row.save(update_fields=['destinasyon', 'ulke'])
            return api_response(True, 'Destinasyon güncellendi', row_to_dict(row))
        if request.method == 'DELETE':
            row.delete()
            return api_response(True, 'Destinasyon silindi')
        return method_not_allowed()
    except ValueError as exc:
        return api_response(False, str(exc), status=400)
    except Exception as exc:
        return api_response(False, str(exc), status=500)
