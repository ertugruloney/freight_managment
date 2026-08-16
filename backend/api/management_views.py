from django.db import IntegrityError, transaction
from django.views.decorators.csrf import csrf_exempt

from .audit import log_change
from .currency_constants import SUPPORTED_CURRENCIES, SUPPORTED_CURRENCY_ROWS
from .models import DestinationDefault, Donem, Line, NavlunFiyatlari, NavlunTeklif, Tedarikci
from .orm_utils import has_model_field, row_to_dict, rows_to_dicts
from .period_utils import ensure_automatic_period_data, ensure_destination_defaults_seeded
from .responses import api_response, method_not_allowed, parse_json_body


def normalize_transfer_port(value):
    if value is None:
        return None
    value = str(value).strip()
    if not value or value == '-':
        return None
    normalized = value.upper().replace('İ', 'I')
    if normalized in ['DIREKT', 'DIRECT', 'DIREK SERVIS', 'DIRECT SERVICE']:
        return 'Direkt'
    return 'Aktarmalı'


VALID_TABLES = {
    'line': {
        'model': Line,
        'order': ['line_adi'],
        'insert': ['line_adi'],
        'update': ['line_adi'],
    },
    'tedarikci': {
        'model': Tedarikci,
        'order': ['sira_no', 'tedarikci_adi'],
        'insert': ['tedarikci_adi', 'tedarikci_kodu', 'aktif', 'sira_no', 'tl_ile_odeme', 'username', 'password'],
        'update': ['tedarikci_adi', 'tedarikci_kodu', 'aktif', 'sira_no', 'tl_ile_odeme', 'username', 'password'],
    },
    'donem': {
        'model': Donem,
        'order': ['-yil', '-ay'],
        'insert': ['donem', 'yil', 'ay', 'faiz', 'para_birimi_kodu'],
        'update': ['donem', 'yil', 'ay', 'faiz', 'para_birimi_kodu'],
    },
}


def normalize_payload(table_name, values, mode):
    allowed = VALID_TABLES[table_name][mode]
    normalized = {}
    for key in allowed:
        if key in values:
            val = values[key]
            if isinstance(val, str):
                val = val.strip()
            if val == '':
                val = None
            if key == 'tedarikci_kodu' and val:
                val = str(val).lower()
            if key == 'para_birimi_kodu' and val:
                val = str(val).upper()
                if val not in SUPPORTED_CURRENCIES:
                    val = None
            if key in ['aktif', 'tl_ile_odeme'] and val is not None:
                val = 1 if bool(val) else 0
            normalized[key] = val
    return normalized


def validate_required(values, required):
    for field in required:
        if values.get(field) in [None, '']:
            return field
    return None


def destination_data():
    ensure_destination_defaults_seeded()
    rows = list(
        DestinationDefault.objects
        .order_by('destinasyon', 'ulke')
    )

    data = []
    for row in rows:
        data.append({
            'id': row.id,
            'destinasyon': row.destinasyon,
            'ulke': row.ulke,
            'line_adi': row.line_adi or '',
            'aktarma_limani': normalize_transfer_port(row.aktarma_limani) or '',
            'transit_sure': row.transit_sure or '',
            'free_time': row.free_time or '',
        })
    return data


@csrf_exempt
def management_collection(request, table_name):
    valid_tables = list(VALID_TABLES.keys()) + ['destinasyon', 'para_birimi']
    if table_name not in valid_tables:
        return api_response(False, 'Geçersiz tablo')

    if request.method == 'GET':
        try:
            if table_name == 'donem':
                ensure_automatic_period_data()
            if table_name == 'destinasyon':
                return api_response(True, 'destinasyon verileri çekildi', destination_data())
            if table_name == 'para_birimi':
                return api_response(True, 'para_birimi verileri çekildi', SUPPORTED_CURRENCY_ROWS)
            config = VALID_TABLES[table_name]
            data = rows_to_dicts(config['model'].objects.order_by(*config['order']))
            return api_response(True, f'{table_name} verileri çekildi', data)
        except Exception as exc:
            return api_response(False, str(exc))

    if request.method == 'POST':
        if table_name not in VALID_TABLES:
            return api_response(False, 'Geçersiz tablo')

        required = {
            'line': ['line_adi'],
            'tedarikci': ['tedarikci_adi', 'tedarikci_kodu'],
            'donem': ['donem', 'yil', 'ay'],
        }[table_name]
        body = parse_json_body(request)
        values = normalize_payload(table_name, body.get('values') or {}, 'insert')
        missing = validate_required(values, required)
        if missing:
            return api_response(False, f'Zorunlu alan eksik: {missing}')

        model = VALID_TABLES[table_name]['model']
        values = {key: value for key, value in values.items() if has_model_field(model, key)}
        try:
            with transaction.atomic():
                instance = model.objects.create(**values)
                log_change(
                    request,
                    'create',
                    table_name,
                    instance.id,
                    None,
                    row_to_dict(instance),
                    f'{table_name} kaydı eklendi',
                )
            return api_response(True, 'Kayıt başarıyla eklendi', {'id': instance.id})
        except IntegrityError:
            return api_response(False, 'Bu kayıt zaten mevcut veya benzersiz alan çakışıyor')
        except Exception as exc:
            return api_response(False, str(exc), status=500)

    return method_not_allowed()


@csrf_exempt
def management_detail(request, table_name, record_id):
    if table_name not in VALID_TABLES:
        return api_response(False, 'Geçersiz tablo')

    model = VALID_TABLES[table_name]['model']
    try:
        instance = model.objects.filter(id=record_id).first()
        if request.method == 'PUT':
            old_row = row_to_dict(instance)
            body = parse_json_body(request)
            values = normalize_payload(table_name, body.get('values') or {}, 'update')
            values = {key: value for key, value in values.items() if has_model_field(model, key)}
            if not values:
                return api_response(False, 'Güncellenecek alan yok')
            if not instance:
                return api_response(False, 'Kayıt bulunamadı', status=404)

            with transaction.atomic():
                for key, value in values.items():
                    setattr(instance, key, value)
                instance.save(update_fields=list(values.keys()))
                instance.refresh_from_db()
                log_change(
                    request,
                    'update',
                    table_name,
                    record_id,
                    old_row,
                    row_to_dict(instance),
                    f'{table_name} kaydı güncellendi',
                )
            return api_response(True, 'Kayıt başarıyla güncellendi')

        if request.method == 'DELETE':
            old_row = row_to_dict(instance)
            with transaction.atomic():
                if instance:
                    instance.delete()
                log_change(
                    request,
                    'delete',
                    table_name,
                    record_id,
                    old_row,
                    None,
                    f'{table_name} kaydı silindi',
                )
            return api_response(True, 'Kayıt başarıyla silindi')

        return method_not_allowed()
    except IntegrityError:
        return api_response(False, 'Benzersiz alan çakışıyor')
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def update_periods_bulk(request):
    if request.method != 'PUT':
        return method_not_allowed()

    body = parse_json_body(request)
    try:
        updated = 0
        with transaction.atomic():
            for row in body.get('rows', []):
                record_id = row.get('id')
                if not record_id:
                    continue
                instance = Donem.objects.filter(id=record_id).first()
                old_row = row_to_dict(instance)
                if not instance:
                    continue
                para_birimi_kodu = row.get('para_birimi_kodu')
                if isinstance(para_birimi_kodu, str):
                    para_birimi_kodu = para_birimi_kodu.strip().upper() or None
                if para_birimi_kodu not in SUPPORTED_CURRENCIES:
                    para_birimi_kodu = None
                instance.faiz = row.get('faiz')
                instance.para_birimi_kodu = para_birimi_kodu
                instance.save(update_fields=['faiz', 'para_birimi_kodu'])
                instance.refresh_from_db()
                log_change(
                    request,
                    'update',
                    'donem',
                    record_id,
                    old_row,
                    row_to_dict(instance),
                    'Dönem faizi güncellendi',
                )
                updated += 1
        return api_response(True, f'{updated} dönem güncellendi')
    except Exception as exc:
        return api_response(False, str(exc), status=500)


def update_destination_row(item):
    ensure_destination_defaults_seeded()
    destination_id = item.get('id')
    defaults = DestinationDefault.objects.filter(id=destination_id).first() if destination_id else None
    rows = list(NavlunFiyatlari.objects.filter(destination_id=destination_id)) if destination_id else []
    changed = len(rows)
    new_dest = (item.get('destinasyon') or '').strip()
    new_country = (item.get('ulke') or '').strip()
    if not new_dest or not new_country:
        raise ValueError('Destinasyon ve ülke alanları zorunludur.')

    if not defaults:
        defaults = DestinationDefault(destinasyon=new_dest, ulke=new_country)

    defaults.destinasyon = new_dest
    defaults.ulke = new_country
    if 'line_adi' in item:
        defaults.line_adi = (item.get('line_adi') or '').strip() or None
    if 'aktarma_limani' in item:
        defaults.aktarma_limani = normalize_transfer_port(item.get('aktarma_limani'))
    if 'transit_sure' in item:
        defaults.transit_sure = str(item.get('transit_sure') or '').strip() or None
    if 'free_time' in item:
        defaults.free_time = str(item.get('free_time') or '').strip() or None
    defaults.save()

    for row in rows:
        update_fields = ['destinasyon', 'ulke']
        row.destinasyon = new_dest
        row.ulke = new_country
        row.save(update_fields=update_fields)
    teklif_rows = NavlunTeklif.objects.filter(destination_id=destination_id)
    for teklif in teklif_rows:
        teklif.destinasyon = new_dest
        teklif.ulke = new_country
        teklif.save(update_fields=['destinasyon', 'ulke'])
    return changed or 1


@csrf_exempt
def update_destination(request):
    if request.method != 'PUT':
        return method_not_allowed()
    body = parse_json_body(request)
    try:
        with transaction.atomic():
            old_rows = rows_to_dicts(NavlunFiyatlari.objects.filter(destination_id=body.get('id')))
            changed = update_destination_row(body)
            new_rows = rows_to_dicts(NavlunFiyatlari.objects.filter(destination_id=body.get('id')))
            log_change(
                request,
                'update',
                'navlun_fiyatlari',
                f"{body.get('old_destinasyon')}|{body.get('old_ulke')}",
                old_rows,
                new_rows,
                'Destinasyon bilgileri güncellendi',
            )
        return api_response(True, f'{changed} kayıt güncellendi')
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def update_destinations_bulk(request):
    if request.method != 'PUT':
        return method_not_allowed()
    body = parse_json_body(request)
    try:
        changed = 0
        with transaction.atomic():
            for item in body.get('rows', []):
                old_rows = rows_to_dicts(NavlunFiyatlari.objects.filter(destination_id=item.get('id')))
                changed += update_destination_row(item)
                new_rows = rows_to_dicts(NavlunFiyatlari.objects.filter(destination_id=item.get('id')))
                log_change(
                    request,
                    'update',
                    'navlun_fiyatlari',
                    f"{item.get('old_destinasyon')}|{item.get('old_ulke')}",
                    old_rows,
                    new_rows,
                    'Destinasyon toplu güncellendi',
                )
        return api_response(True, f'{changed} kayıt güncellendi')
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def delete_destination(request):
    if request.method != 'POST':
        return method_not_allowed()
    body = parse_json_body(request)
    try:
        with transaction.atomic():
            ensure_destination_defaults_seeded()
            destination_id = body.get('id')
            queryset = NavlunFiyatlari.objects.filter(destination_id=destination_id)
            old_rows = rows_to_dicts(queryset)
            deleted = queryset.count()
            queryset.delete()
            NavlunTeklif.objects.filter(destination_id=destination_id).delete()
            DestinationDefault.objects.filter(id=destination_id).delete()
            log_change(
                request,
                'delete',
                'navlun_fiyatlari',
                f"{body.get('destinasyon')}|{body.get('ulke')}",
                old_rows,
                None,
                'Destinasyon kayıtları silindi',
            )
        return api_response(True, f'{deleted} kayıt silindi')
    except Exception as exc:
        return api_response(False, str(exc), status=500)
