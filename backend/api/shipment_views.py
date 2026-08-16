from django.db import connection, transaction
from django.views.decorators.csrf import csrf_exempt

from .models import GerceklesenSevkiyat
from .orm_utils import row_to_dict, rows_to_dicts
from .responses import api_response, method_not_allowed, parse_json_body


FIELDS = [
    'yil', 'hafta', 'sevkiyat_tarihi', 'siparis_numarasi', 'fatura_numarasi', 'musteri_adi',
    'tasima_yolu', 'yuk_tipi', 'teslim_sekli', 'destinasyon', 'ulke',
    'tedarikci_kodu', 'tedarikci_adi', 'line_adi', 'konteyner_tipi',
    'konteyner_adedi', 'birim_fiyat', 'para_birimi',
    'ic_nakliye_dahil', 'notlar',
]


def ensure_table():
    if GerceklesenSevkiyat._meta.db_table not in connection.introspection.table_names():
        with connection.schema_editor() as schema_editor:
            schema_editor.create_model(GerceklesenSevkiyat)
        return
    columns = {
        column.name
        for column in connection.introspection.get_table_description(
            connection.cursor(), GerceklesenSevkiyat._meta.db_table
        )
    }
    for column in ['siparis_numarasi', 'fatura_numarasi', 'musteri_adi', 'tasima_yolu', 'yuk_tipi', 'teslim_sekli']:
        if column not in columns:
            with connection.cursor() as cursor:
                cursor.execute(f'ALTER TABLE {GerceklesenSevkiyat._meta.db_table} ADD COLUMN {column} text NULL')


def normalized_values(body):
    values = {field: body.get(field) for field in FIELDS if field in body}
    for field in ['sevkiyat_tarihi', 'siparis_numarasi', 'fatura_numarasi', 'musteri_adi', 'tasima_yolu', 'yuk_tipi', 'teslim_sekli', 'destinasyon', 'ulke', 'tedarikci_kodu', 'tedarikci_adi', 'line_adi', 'konteyner_tipi', 'para_birimi', 'ic_nakliye_dahil', 'notlar']:
        if field in values:
            values[field] = str(values[field] or '').strip() or None
    values['yil'] = int(values.get('yil') or 0)
    values['hafta'] = int(values.get('hafta') or 0)
    values['konteyner_adedi'] = max(1, int(values.get('konteyner_adedi') or 1))
    values['birim_fiyat'] = float(values['birim_fiyat']) if values.get('birim_fiyat') not in [None, ''] else None
    if not values.get('destinasyon'):
        raise ValueError('Destinasyon zorunludur.')
    if values['yil'] < 2000 or values['yil'] > 2100:
        raise ValueError('Geçerli bir yıl giriniz.')
    if values['hafta'] < 1 or values['hafta'] > 52:
        raise ValueError('Hafta 1 ile 52 arasında olmalıdır.')
    return values


@csrf_exempt
def shipments_collection(request):
    try:
        ensure_table()
        if request.method == 'GET':
            queryset = GerceklesenSevkiyat.objects.all()
            year = request.GET.get('yil')
            if year:
                queryset = queryset.filter(yil=int(year))
            return api_response(True, 'Gerçekleşen sevkiyatlar çekildi', rows_to_dicts(queryset.order_by('hafta', 'sevkiyat_tarihi', 'id')))
        if request.method == 'POST':
            shipment = GerceklesenSevkiyat.objects.create(**normalized_values(parse_json_body(request)))
            return api_response(True, 'Sevkiyat kaydedildi', row_to_dict(shipment))
        return method_not_allowed()
    except (ValueError, TypeError) as exc:
        return api_response(False, str(exc), status=400)
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def shipments_bulk_import(request):
    if request.method != 'POST':
        return method_not_allowed()
    try:
        ensure_table()
        rows = parse_json_body(request).get('rows') or []
        if not rows:
            return api_response(False, 'Excel dosyasında aktarılacak satır bulunamadı.', status=400)
        normalized_rows = []
        errors = []
        for index, row in enumerate(rows, start=2):
            try:
                normalized_rows.append(normalized_values(row))
            except (ValueError, TypeError) as exc:
                errors.append(f'{index}. satır: {exc}')
        if errors:
            return api_response(False, 'Excel doğrulama hataları', {'errors': errors}, status=400)
        with transaction.atomic():
            GerceklesenSevkiyat.objects.bulk_create(
                [GerceklesenSevkiyat(**values) for values in normalized_rows]
            )
        return api_response(True, f'{len(normalized_rows)} sevkiyat Excel’den aktarıldı', {'saved_count': len(normalized_rows)})
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def shipment_detail(request, record_id):
    try:
        ensure_table()
        shipment = GerceklesenSevkiyat.objects.filter(id=record_id).first()
        if not shipment:
            return api_response(False, 'Sevkiyat bulunamadı', status=404)
        if request.method == 'PUT':
            values = normalized_values(parse_json_body(request))
            for field, value in values.items():
                setattr(shipment, field, value)
            shipment.save(update_fields=list(values.keys()))
            return api_response(True, 'Sevkiyat güncellendi', row_to_dict(shipment))
        if request.method == 'DELETE':
            shipment.delete()
            return api_response(True, 'Sevkiyat silindi')
        return method_not_allowed()
    except (ValueError, TypeError) as exc:
        return api_response(False, str(exc), status=400)
    except Exception as exc:
        return api_response(False, str(exc), status=500)
