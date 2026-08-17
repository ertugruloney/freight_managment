from contextlib import contextmanager
import fcntl

from django.conf import settings
from django.utils import timezone
from django.db import connection

from .models import DestinationDefault, Donem, NavlunFiyatlari, NavlunTeklif, Tedarikci
from .orm_utils import model_field_names


@contextmanager
def automatic_period_lock():
    """Serialize automatic seed writes across Gunicorn worker processes."""
    database_name = str(settings.DATABASES['default']['NAME'])
    lock_path = f'{database_name}.automatic-period.lock'
    with open(lock_path, 'a', encoding='utf-8') as lock_file:
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def period_name(year, month):
    return f'{year} - {month}.'


def add_month(year, month, amount=1):
    month_index = (year * 12) + (month - 1) + amount
    return month_index // 12, (month_index % 12) + 1


def active_submission_period_date(today=None):
    today = today or timezone.localdate()
    year, month = today.year, today.month
    if today.day >= 25:
        year, month = add_month(year, month, 1)
    return year, month


def active_submission_period_name(today=None):
    year, month = active_submission_period_date(today)
    return period_name(year, month)


def supplier_codes_from_model():
    fields = model_field_names(NavlunFiyatlari)
    return sorted(field.removesuffix('_line_adi') for field in fields if field.endswith('_line_adi'))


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


def safe_float(value):
    if value in [None, '', '-']:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def ensure_destination_default_table():
    if DestinationDefault._meta.db_table not in connection.introspection.table_names():
        with connection.schema_editor() as schema_editor:
            schema_editor.create_model(DestinationDefault)
    ensure_destination_link_columns()


def ensure_destination_link_columns():
    tables = set(connection.introspection.table_names())
    for table_name in ['navlun_fiyatlari', 'navlun_teklif']:
        if table_name not in tables:
            continue
        columns = {
            column.name
            for column in connection.introspection.get_table_description(connection.cursor(), table_name)
        }
        if 'destination_id' not in columns:
            with connection.cursor() as cursor:
                cursor.execute(f'ALTER TABLE {table_name} ADD COLUMN destination_id integer NULL')


def ensure_navlun_teklif_table():
    table_name = NavlunTeklif._meta.db_table
    if table_name not in connection.introspection.table_names():
        with connection.schema_editor() as schema_editor:
            schema_editor.create_model(NavlunTeklif)
        return

    columns = {
        column.name
        for column in connection.introspection.get_table_description(connection.cursor(), table_name)
    }
    if 'ic_nakliye_dahil' not in columns:
        with connection.cursor() as cursor:
            cursor.execute(f'ALTER TABLE {table_name} ADD COLUMN ic_nakliye_dahil text NULL')
    if 'destination_id' not in columns:
        with connection.cursor() as cursor:
            cursor.execute(f'ALTER TABLE {table_name} ADD COLUMN destination_id integer NULL')


def ensure_destination_defaults_seeded():
    ensure_destination_default_table()
    # Destination defaults belong exclusively to the Teklifler management
    # screen. Dashboard/offer-entry rows must never create or update them.
    backfill_destination_ids()


def backfill_destination_ids():
    defaults = list(DestinationDefault.objects.order_by('id'))
    first_id_by_name = {}
    for default in defaults:
        first_id_by_name.setdefault((default.destinasyon, default.ulke), default.id)

    for model in [NavlunFiyatlari, NavlunTeklif]:
        for row in model.objects.filter(destination_id__isnull=True):
            destination_id = first_id_by_name.get((row.destinasyon, row.ulke))
            if destination_id:
                row.destination_id = destination_id
                row.save(update_fields=['destination_id'])


def destination_defaults(destinasyon, ulke, destination_id=None):
    ensure_destination_defaults_seeded()
    defaults = (
        DestinationDefault.objects.filter(id=destination_id).first()
        if destination_id
        else DestinationDefault.objects.filter(destinasyon=destinasyon, ulke=ulke).order_by('id').first()
    )
    if not defaults:
        return {}

    values = {}
    for code in supplier_codes_from_model():
        for suffix in ['line_adi', 'aktarma_limani', 'transit_sure', 'free_time']:
            value = getattr(defaults, suffix, None)
            if value:
                values[f'{code}_{suffix}'] = value
    return values


def teklif_defaults(destinasyon, ulke, ensure_seed=True, destination_id=None):
    if ensure_seed:
        ensure_destination_defaults_seeded()
    defaults = (
        DestinationDefault.objects.filter(id=destination_id).first()
        if destination_id
        else DestinationDefault.objects.filter(destinasyon=destinasyon, ulke=ulke).order_by('id').first()
    )
    if not defaults:
        return {}
    return {
        'line_adi': defaults.line_adi,
        'aktarma_limani': defaults.aktarma_limani,
        'transit_sure': defaults.transit_sure,
        'free_time': defaults.free_time,
    }


def active_supplier_codes():
    return list(
        Tedarikci.objects
        .filter(aktif=1)
        .order_by('sira_no', 'tedarikci_adi')
        .values_list('tedarikci_kodu', flat=True)
    )


def aggregate_supplier_code(supplier_code):
    """Resolve an API supplier code to the legacy aggregate-table column prefix."""
    available_codes = supplier_codes_from_model()
    normalized_code = str(supplier_code or '').strip().lower()
    if normalized_code in available_codes:
        return normalized_code

    supplier = Tedarikci.objects.filter(tedarikci_kodu=supplier_code).first()
    supplier_name = (supplier.tedarikci_adi if supplier else '').strip().lower()
    supplier_name = supplier_name.replace('ı', 'i').replace('ş', 's').replace('ğ', 'g').replace('ü', 'u').replace('ö', 'o').replace('ç', 'c')
    for available_code in available_codes:
        if supplier_name == available_code or supplier_name.startswith(f'{available_code} '):
            return available_code
    return normalized_code


def aggregate_for_teklif(teklif):
    aggregate = NavlunFiyatlari.objects.filter(
        destination_id=teklif.destination_id,
        donem=teklif.donem,
    ).first()
    if not aggregate:
        aggregate = NavlunFiyatlari.objects.create(
            destination_id=teklif.destination_id,
            destinasyon=teklif.destinasyon,
            ulke=teklif.ulke,
            donem=teklif.donem,
        )
    code = aggregate_supplier_code(teklif.tedarikci_kodu)
    field_map = {
        f'{code}_line_adi': teklif.line_adi,
        f'{code}_aktarma_limani': teklif.aktarma_limani,
        f'{code}_transit_sure': teklif.transit_sure,
        f'{code}_free_time': teklif.free_time,
        f'{code}_para_birimi': teklif.para_birimi,
        f'{code}_20dc': teklif.fiyat_20dc,
        f'{code}_40hc': teklif.fiyat_40hc,
    }
    update_fields = []
    for field, value in field_map.items():
        if hasattr(aggregate, field):
            setattr(aggregate, field, value)
            update_fields.append(field)
    if teklif.ozel_not and not aggregate.ozel_not:
        aggregate.ozel_not = teklif.ozel_not
        update_fields.append('ozel_not')
    if update_fields:
        aggregate.save(update_fields=update_fields)
    return aggregate


def sync_aggregate_from_teklif(teklif):
    return aggregate_for_teklif(teklif)


def ensure_teklif_for(donem, destinasyon, ulke, supplier_code, source_row=None, ensure_seed=True, destination_id=None):
    defaults = teklif_defaults(destinasyon, ulke, ensure_seed=ensure_seed, destination_id=destination_id)
    if source_row:
        aggregate_code = aggregate_supplier_code(supplier_code)
        defaults.update({
            'line_adi': getattr(source_row, f'{aggregate_code}_line_adi', None) or defaults.get('line_adi'),
            'aktarma_limani': normalize_transfer_port(getattr(source_row, f'{aggregate_code}_aktarma_limani', None)) or defaults.get('aktarma_limani'),
            'transit_sure': getattr(source_row, f'{aggregate_code}_transit_sure', None) or defaults.get('transit_sure'),
            'free_time': getattr(source_row, f'{aggregate_code}_free_time', None) or defaults.get('free_time'),
            'para_birimi': getattr(source_row, f'{aggregate_code}_para_birimi', None),
            'fiyat_20dc': safe_float(getattr(source_row, f'{aggregate_code}_20dc', None)),
            'fiyat_40hc': safe_float(getattr(source_row, f'{aggregate_code}_40hc', None)),
            'ozel_not': source_row.ozel_not,
        })
    teklif = NavlunTeklif.objects.filter(
        destination_id=destination_id,
        donem=donem,
        tedarikci_kodu=supplier_code,
        destinasyon=destinasyon,
        ulke=ulke,
    ).first()
    if teklif:
        return teklif

    teklif = NavlunTeklif.objects.create(
        destination_id=destination_id,
        donem=donem,
        tedarikci_kodu=supplier_code,
        destinasyon=destinasyon,
        ulke=ulke,
        **defaults,
    )
    sync_aggregate_from_teklif(teklif)
    return teklif


def ensure_teklif_seeded():
    ensure_navlun_teklif_table()
    ensure_destination_defaults_seeded()
    supplier_codes = active_supplier_codes()
    existing_keys = set(NavlunTeklif.objects.values_list('donem', 'tedarikci_kodu', 'destination_id'))
    for row in NavlunFiyatlari.objects.exclude(destinasyon__isnull=True).exclude(ulke__isnull=True):
        if not row.donem:
            continue
        for supplier_code in supplier_codes:
            key = (row.donem, supplier_code, row.destination_id)
            if key in existing_keys:
                continue
            ensure_teklif_for(row.donem, row.destinasyon, row.ulke, supplier_code, source_row=row, ensure_seed=False, destination_id=row.destination_id)
            existing_keys.add(key)


def ensure_period(year, month):
    donem = period_name(year, month)
    Donem.objects.get_or_create(
        donem=donem,
        defaults={
            'yil': year,
            'ay': month,
            'faiz': 0,
            'para_birimi_kodu': 'USD',
        },
    )
    return donem


def ensure_period_rows(donem):
    ensure_navlun_teklif_table()
    ensure_destination_defaults_seeded()
    destinations = (
        DestinationDefault.objects
        .exclude(destinasyon__isnull=True)
        .exclude(ulke__isnull=True)
        .values('id', 'destinasyon', 'ulke')
    )
    for destination in destinations:
        destination_id = destination['id']
        destinasyon = destination['destinasyon']
        ulke = destination['ulke']
        aggregate = NavlunFiyatlari.objects.filter(destination_id=destination_id, donem=donem).first()
        if not aggregate:
            # Some legacy destination definitions share the same name but have
            # different IDs. A record already entered for that destination and
            # period must be reused rather than creating a visible duplicate.
            aggregate = NavlunFiyatlari.objects.filter(
                destination_id__gte=0,
                destinasyon__iexact=destinasyon,
                ulke__iexact=ulke,
                donem=donem,
            ).order_by('id').first()
        if aggregate:
            if aggregate.destination_id is None:
                aggregate.destination_id = destination_id
                aggregate.save(update_fields=['destination_id'])
        else:
            values = {
                'destination_id': destination_id,
                'destinasyon': destinasyon,
                'ulke': ulke,
                'donem': donem,
            }
            values.update(destination_defaults(destinasyon, ulke, destination_id=destination_id))
            aggregate = NavlunFiyatlari.objects.create(**values)
        for supplier_code in active_supplier_codes():
            ensure_teklif_for(donem, destinasyon, ulke, supplier_code, source_row=aggregate, ensure_seed=False, destination_id=destination_id)


def ensure_automatic_period_data(today=None):
    with automatic_period_lock():
        ensure_teklif_seeded()
        year, month = active_submission_period_date(today)
        donem = ensure_period(year, month)
        ensure_period_rows(donem)
        return donem
