from django.db import connection
from django.views.decorators.csrf import csrf_exempt

from .models import SevkiyatTedarikci
from .orm_utils import row_to_dict, rows_to_dicts
from .responses import api_response, method_not_allowed, parse_json_body


def ensure_table():
    if SevkiyatTedarikci._meta.db_table not in connection.introspection.table_names():
        with connection.schema_editor() as schema_editor:
            schema_editor.create_model(SevkiyatTedarikci)


def supplier_name(request):
    name = (parse_json_body(request).get('tedarikci_adi') or '').strip()
    if not name:
        raise ValueError('Tedarikçi adı zorunludur.')
    return name


@csrf_exempt
def suppliers_collection(request):
    try:
        ensure_table()
        if request.method == 'GET':
            return api_response(True, 'Tedarikçiler çekildi', rows_to_dicts(SevkiyatTedarikci.objects.order_by('tedarikci_adi')))
        if request.method == 'POST':
            name = supplier_name(request)
            if SevkiyatTedarikci.objects.filter(tedarikci_adi=name).exists():
                return api_response(False, 'Bu tedarikçi zaten kayıtlı.', status=400)
            row = SevkiyatTedarikci.objects.create(tedarikci_adi=name)
            return api_response(True, 'Tedarikçi eklendi', row_to_dict(row))
        return method_not_allowed()
    except ValueError as exc:
        return api_response(False, str(exc), status=400)
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def supplier_detail(request, record_id):
    try:
        ensure_table()
        row = SevkiyatTedarikci.objects.filter(id=record_id).first()
        if not row:
            return api_response(False, 'Tedarikçi bulunamadı', status=404)
        if request.method == 'PUT':
            name = supplier_name(request)
            if SevkiyatTedarikci.objects.filter(tedarikci_adi=name).exclude(id=record_id).exists():
                return api_response(False, 'Bu tedarikçi zaten kayıtlı.', status=400)
            row.tedarikci_adi = name
            row.save(update_fields=['tedarikci_adi'])
            return api_response(True, 'Tedarikçi güncellendi', row_to_dict(row))
        if request.method == 'DELETE':
            row.delete()
            return api_response(True, 'Tedarikçi silindi')
        return method_not_allowed()
    except ValueError as exc:
        return api_response(False, str(exc), status=400)
    except Exception as exc:
        return api_response(False, str(exc), status=500)
