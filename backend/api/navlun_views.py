from django.db import transaction
from django.views.decorators.csrf import csrf_exempt

from .audit import log_change
from .currency_constants import SUPPORTED_CURRENCIES
from .models import Donem, NavlunFiyatlari, NavlunTeklif, Tedarikci
from .orm_utils import has_model_field, model_field_names, row_to_dict, rows_to_dicts
from .period_utils import aggregate_supplier_code, ensure_automatic_period_data, ensure_teklif_for, sync_aggregate_from_teklif
from .responses import api_response, method_not_allowed, parse_json_body


def request_user(request):
    return {
        'is_admin': str(request.headers.get('X-Is-Admin', '')).lower() == 'true',
        'tedarikci_kodu': (request.headers.get('X-Supplier-Code') or '').strip().lower(),
    }


def blank(value):
    return value is None or str(value).strip() == ''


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


def normalize_currency(value):
    currency = (value or '').strip().upper()
    return currency if currency in SUPPORTED_CURRENCIES else None


def normalize_ic_nakliye(value):
    value = (value or '').strip()
    if not value:
        return None
    normalized = value.upper().replace('İ', 'I').replace('Ğ', 'G')
    if normalized in ['DAHIL', 'IC NAKLIYE DAHIL']:
        return 'Dahil'
    if normalized in ['DAHIL DEGIL', 'DAHIL DEĞIL', 'IC NAKLIYE DAHIL DEGIL', 'IC NAKLIYE DAHIL DEĞIL']:
        return 'Dahil Değil'
    return None


def normalize_transfer_ports_in_rows(rows):
    for row in rows:
        for key, value in list(row.items()):
            if key.endswith('_aktarma_limani'):
                row[key] = normalize_transfer_port(value)
    return rows


def include_teklif_fields(rows):
    if not rows:
        return rows

    periods = {row.get('donem') for row in rows if row.get('donem')}
    if not periods:
        return rows

    def destination_key(item):
        destination_id = item.get('destination_id') if isinstance(item, dict) else item.destination_id
        if destination_id is not None:
            return ('id', destination_id)
        destinasyon = item.get('destinasyon') if isinstance(item, dict) else item.destinasyon
        ulke = item.get('ulke') if isinstance(item, dict) else item.ulke
        return ('name', str(destinasyon or '').strip().lower(), str(ulke or '').strip().lower())

    teklif_map = {}
    for teklif in NavlunTeklif.objects.filter(donem__in=periods):
        key = (teklif.donem, destination_key(teklif), teklif.tedarikci_kodu)
        teklif_map[key] = teklif

    for row in rows:
        key = (row.get('donem'), destination_key(row))
        for supplier_code in active_supplier_codes():
            teklif = teklif_map.get((*key, supplier_code))
            field_map = {
                'line_adi': 'line_adi',
                'aktarma_limani': 'aktarma_limani',
                'transit_sure': 'transit_sure',
                'free_time': 'free_time',
                'para_birimi': 'para_birimi',
                '20dc': 'fiyat_20dc',
                '40hc': 'fiyat_40hc',
                'ic_nakliye_dahil': 'ic_nakliye_dahil',
            }
            for response_suffix, teklif_field in field_map.items():
                row[f'{supplier_code}_{response_suffix}'] = (
                    getattr(teklif, teklif_field, None) if teklif else None
                )
    return rows


def supplier_codes_from_model():
    fields = model_field_names(NavlunFiyatlari)
    return sorted(field.removesuffix('_line_adi') for field in fields if field.endswith('_line_adi'))


def active_suppliers():
    return list(Tedarikci.objects.filter(aktif=1).order_by('sira_no', 'tedarikci_adi'))


def active_supplier_codes():
    return [supplier.tedarikci_kodu for supplier in active_suppliers()]


def resolve_supplier_code(request, body):
    user = request_user(request)
    all_codes = active_supplier_codes()
    kod = (body.get('tedarikci_kodu') or '').strip().lower()
    if not user['is_admin']:
        kod = user['tedarikci_kodu']
    if not kod or kod not in all_codes:
        return None, user, all_codes
    return kod, user, all_codes


def supplier_values(kod, item, f20=None, f40=None):
    return {
        'line_adi': item.get('line_adi') or None,
        'aktarma_limani': normalize_transfer_port(item.get('aktarma_limani')),
        'transit_sure': item.get('transit_sure') or None,
        'free_time': item.get('free_time') or None,
        'para_birimi': normalize_currency(item.get('para_birimi')),
        'fiyat_20dc': f20,
        'fiyat_40hc': f40,
        'ic_nakliye_dahil': normalize_ic_nakliye(item.get('ic_nakliye_dahil')),
    }


def update_supplier_columns(instance, kod, item, f20, f40, blank_only=False):
    teklif = ensure_teklif_for(
        instance.donem,
        instance.destinasyon,
        instance.ulke,
        kod,
        source_row=instance,
        destination_id=instance.destination_id,
    )
    values = supplier_values(kod, item, f20, f40)
    values = {field: value for field, value in values.items() if has_model_field(NavlunTeklif, field)}

    if blank_only:
        values = {field: value for field, value in values.items() if blank(getattr(teklif, field, None)) and not blank(value)}

    if not values:
        return 0

    for field, value in values.items():
        setattr(teklif, field, value)
    teklif.save(update_fields=list(values.keys()))
    sync_aggregate_from_teklif(teklif)
    return 1


def get_faiz_by_donem(donem):
    if not donem or donem == 'Tümü':
        return None, None
    result = Donem.objects.filter(donem=donem).first()
    if result:
        return (float(result.faiz) if result.faiz is not None else None, result.para_birimi_kodu)
    return None, None


def hesapla_ana_para_faizli_fiyattan(faizli_fiyat, faiz_orani, vade_gunu=30):
    try:
        if faizli_fiyat is None or faizli_fiyat <= 0:
            return None
        if faiz_orani is None or faiz_orani < 0:
            return faizli_fiyat
        if vade_gunu <= 0:
            vade_gunu = 30

        faiz_carpani = 1 + (faiz_orani / 100) * (vade_gunu / 365)
        return faizli_fiyat / faiz_carpani
    except (ValueError, TypeError, ZeroDivisionError):
        return None


def supplier_payload(supplier):
    return {
        'tedarikci_adi': supplier.tedarikci_adi,
        'tedarikci_kodu': supplier.tedarikci_kodu,
        'tl_ile_odeme': supplier.tl_ile_odeme or 0,
    }


def get_navlun_fiyatlari(request):
    try:
        ensure_automatic_period_data()
        user = request_user(request)
        suppliers = active_suppliers()
        if not user['is_admin'] and user['tedarikci_kodu']:
            suppliers = [supplier for supplier in suppliers if supplier.tedarikci_kodu == user['tedarikci_kodu']]
        tedarikciler = [supplier_payload(supplier) for supplier in suppliers]

        rows = include_teklif_fields(normalize_transfer_ports_in_rows(rows_to_dicts(NavlunFiyatlari.objects.all())))
        if not user['is_admin'] and user['tedarikci_kodu']:
            kod = user['tedarikci_kodu']
            allowed_cols = {
                'id',
                'destination_id',
                'destinasyon',
                'ulke',
                'donem',
                'ozel_not',
                f'{kod}_line_adi',
                f'{kod}_aktarma_limani',
                f'{kod}_transit_sure',
                f'{kod}_free_time',
                f'{kod}_para_birimi',
                f'{kod}_20dc',
                f'{kod}_40hc',
                f'{kod}_ic_nakliye_dahil',
            }
            rows = [{key: value for key, value in row.items() if key in allowed_cols} for row in rows]
        return api_response(True, 'Veriler başarıyla çekildi', {
            'tedarikciler': tedarikciler,
            'kayitlar': rows,
        })
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def navlun_root(request):
    if request.method == 'GET':
        return get_navlun_fiyatlari(request)
    return method_not_allowed()


@csrf_exempt
def delete_navlun_teklif(request):
    if request.method != 'DELETE':
        return method_not_allowed()

    body = parse_json_body(request)
    try:
        user = request_user(request)
        record_id = body.get('id')
        supplier_code = (body.get('tedarikci_kodu') or '').strip().lower()
        active_codes = active_supplier_codes()

        if not user['is_admin']:
            supplier_code = user['tedarikci_kodu']
        if not record_id or supplier_code not in active_codes:
            return api_response(False, 'Geçersiz teklif bilgisi', status=400)

        instance = NavlunFiyatlari.objects.filter(id=record_id).first()
        if not instance:
            return api_response(False, 'Teklif kaydı bulunamadı', status=404)

        teklifler = list(NavlunTeklif.objects.filter(
            destination_id=instance.destination_id,
            donem=instance.donem,
            tedarikci_kodu=supplier_code,
        ).order_by('id'))
        if not teklifler:
            return api_response(False, 'Silinecek teklif bulunamadı', status=404)

        old_rows = [row_to_dict(item) for item in teklifler]
        offer_fields = [
            'line_adi', 'aktarma_limani', 'transit_sure', 'free_time',
            'para_birimi', 'fiyat_20dc', 'fiyat_40hc',
            'ic_nakliye_dahil', 'ozel_not',
        ]

        with transaction.atomic():
            deleted_offer_id = teklifler[0].id
            NavlunTeklif.objects.filter(id__in=[item.id for item in teklifler]).delete()

            aggregate_code = aggregate_supplier_code(supplier_code)
            aggregate_field_map = {
                'line_adi': f'{aggregate_code}_line_adi',
                'aktarma_limani': f'{aggregate_code}_aktarma_limani',
                'transit_sure': f'{aggregate_code}_transit_sure',
                'free_time': f'{aggregate_code}_free_time',
                'para_birimi': f'{aggregate_code}_para_birimi',
                'fiyat_20dc': f'{aggregate_code}_20dc',
                'fiyat_40hc': f'{aggregate_code}_40hc',
                'ic_nakliye_dahil': f'{aggregate_code}_ic_nakliye_dahil',
            }
            cleared_aggregate_fields = []
            for aggregate_field in aggregate_field_map.values():
                if has_model_field(NavlunFiyatlari, aggregate_field):
                    setattr(instance, aggregate_field, None)
                    cleared_aggregate_fields.append(aggregate_field)

            remaining_offers = NavlunTeklif.objects.filter(
                destination_id=instance.destination_id,
                donem=instance.donem,
            )
            has_remaining_offer = any(
                any(not blank(getattr(item, field, None)) for field in offer_fields)
                for item in remaining_offers
            )
            if has_remaining_offer:
                if cleared_aggregate_fields:
                    instance.save(update_fields=cleared_aggregate_fields)
            else:
                instance.delete()

            log_change(
                request,
                'delete',
                'navlun_teklif',
                deleted_offer_id,
                old_rows,
                None,
                f'{supplier_code} tedarikçisine ait navlun teklifi silindi',
            )

        return api_response(True, 'Teklif başarıyla silindi')
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def delete_navlun_kayit(request):
    """Delete a dashboard aggregate record together with all of its offers."""
    if request.method != 'DELETE':
        return method_not_allowed()

    body = parse_json_body(request)
    try:
        user = request_user(request)
        if not user['is_admin']:
            return api_response(False, 'Genel kayıt silme yetkisi sadece yöneticilerdedir.', status=403)

        record_id = body.get('id')
        if not record_id:
            return api_response(False, 'Geçersiz kayıt bilgisi', status=400)

        instance = NavlunFiyatlari.objects.filter(id=record_id).first()
        if not instance:
            return api_response(False, 'Silinecek kayıt bulunamadı', status=404)

        old_row = row_to_dict(instance)
        teklifler = NavlunTeklif.objects.filter(
            destination_id=instance.destination_id,
            donem=instance.donem,
        )
        old_offers = rows_to_dicts(teklifler)

        with transaction.atomic():
            teklifler.delete()
            instance.delete()
            log_change(
                request,
                'delete',
                'navlun_fiyatlari',
                record_id,
                {'kayit': old_row, 'teklifler': old_offers},
                None,
                'Dashboard genel navlun kaydı ve bağlı teklifler silindi',
            )

        return api_response(True, 'Genel kayıt ve bağlı teklifler başarıyla silindi')
    except Exception as exc:
        return api_response(False, str(exc), status=500)


def teklif_field_from_dashboard_column(db_col, suppliers):
    for supplier in suppliers:
        kod = supplier.tedarikci_kodu
        mapping = {
            f'{kod}_line_adi': 'line_adi',
            f'{kod}_aktarma_limani': 'aktarma_limani',
            f'{kod}_transit_sure': 'transit_sure',
            f'{kod}_free_time': 'free_time',
            f'{kod}_para_birimi': 'para_birimi',
            f'{kod}_20dc': 'fiyat_20dc',
            f'{kod}_40hc': 'fiyat_40hc',
            f'{kod}_ic_nakliye_dahil': 'ic_nakliye_dahil',
        }
        if db_col in mapping:
            return kod, mapping[db_col]
    return None, None


@csrf_exempt
def update_navlun_fiyatlari(request):
    if request.method != 'PUT':
        return method_not_allowed()

    body = parse_json_body(request)
    try:
        user = request_user(request)
        suppliers = active_suppliers()
        tedarikci_tl_odeme = {supplier.tedarikci_kodu: supplier.tl_ile_odeme == 1 for supplier in suppliers}
        active_codes = [supplier.tedarikci_kodu for supplier in suppliers]
        if not user['is_admin'] and user['tedarikci_kodu'] not in active_codes:
            return api_response(False, 'Geçersiz tedarikçi', status=403)

        with transaction.atomic():
            for row in body.get('rows', []):
                record_id = row.get('id')
                donem = row.get('donem')
                faiz_orani, faiz_para_birimi = get_faiz_by_donem(donem) if donem else (None, None)
                instance = NavlunFiyatlari.objects.filter(id=record_id).first() if record_id else None
                old_row = row_to_dict(instance)
                if not instance:
                    continue

                update_fields = []
                for db_col, val in (row.get('updates') or {}).items():
                    tedarikci_kod, teklif_field = teklif_field_from_dashboard_column(db_col, suppliers)
                    if not teklif_field and not has_model_field(NavlunFiyatlari, db_col):
                        continue
                    if val == '':
                        val = None

                    if not user['is_admin'] and tedarikci_kod != user['tedarikci_kodu']:
                        continue
                    teklif = None
                    if teklif_field:
                        teklif = ensure_teklif_for(
                            instance.donem,
                            instance.destinasyon,
                            instance.ulke,
                            tedarikci_kod,
                            source_row=instance,
                            destination_id=instance.destination_id,
                        )
                    if not user['is_admin'] and teklif and not blank(getattr(teklif, teklif_field, None)):
                        continue
                    if not teklif_field and not user['is_admin']:
                        continue

                    is_price_col = False
                    para_birimi_kol = None
                    if teklif_field in ['fiyat_20dc', 'fiyat_40hc']:
                        is_price_col = True
                        para_birimi_kol = f'{tedarikci_kod}_para_birimi'

                    if db_col.endswith('_aktarma_limani'):
                        val = normalize_transfer_port(val)
                    if teklif_field == 'para_birimi':
                        val = normalize_currency(val)
                    if teklif_field == 'ic_nakliye_dahil':
                        val = normalize_ic_nakliye(val)

                    if is_price_col and val is not None:
                        try:
                            fiyat_float = float(val)
                            para_birimi = (row.get('updates') or {}).get(para_birimi_kol, '')
                            if (
                                fiyat_float > 0
                                and tedarikci_tl_odeme.get(tedarikci_kod, False)
                                and para_birimi
                                and str(para_birimi).upper() in ['TRY', 'TL']
                                and faiz_orani is not None
                                and faiz_para_birimi
                                and str(faiz_para_birimi).upper() in ['TRY', 'TL']
                            ):
                                ana_para = hesapla_ana_para_faizli_fiyattan(fiyat_float, faiz_orani)
                                if ana_para is not None:
                                    val = ana_para
                        except (ValueError, TypeError):
                            pass

                    if teklif:
                        setattr(teklif, teklif_field, val)
                        teklif.save(update_fields=[teklif_field])
                        sync_aggregate_from_teklif(teklif)
                    else:
                        setattr(instance, db_col, val)
                        update_fields.append(db_col)

                if update_fields:
                    instance.save(update_fields=update_fields)
                if update_fields or (row.get('updates') or {}):
                    instance.refresh_from_db()
                    log_change(
                        request,
                        'update',
                        'navlun_fiyatlari',
                        record_id,
                        old_row,
                        row_to_dict(instance),
                        'Dashboard navlun kaydı güncellendi',
                    )

        return api_response(True, 'Veritabanı başarıyla güncellendi')
    except Exception as exc:
        return api_response(False, str(exc), status=500)


def apply_interest_for_supplier(kod, donem, para_birimi, f20, f40):
    supplier = Tedarikci.objects.filter(tedarikci_kodu=kod, aktif=1).first()
    tl_ile_odeme = bool(supplier and supplier.tl_ile_odeme == 1)
    faiz_orani, faiz_para_birimi = get_faiz_by_donem(donem)
    pb = para_birimi or ''
    if tl_ile_odeme and pb.upper() in ['TRY', 'TL'] and faiz_orani is not None and faiz_para_birimi and faiz_para_birimi.upper() in ['TRY', 'TL']:
        if f20 is not None and f20 > 0:
            f20 = hesapla_ana_para_faizli_fiyattan(f20, faiz_orani)
        if f40 is not None and f40 > 0:
            f40 = hesapla_ana_para_faizli_fiyattan(f40, faiz_orani)
    return f20, f40


@csrf_exempt
def add_new_navlun(request):
    if request.method != 'POST':
        return method_not_allowed()

    body = parse_json_body(request)
    try:
        kod, _user, _all_suppliers = resolve_supplier_code(request, body)
        if not kod:
            return api_response(False, 'Geçersiz tedarikçi', status=403)

        f20, f40 = apply_interest_for_supplier(kod, body.get('donem'), body.get('para_birimi') or '', body.get('fiyat_20dc'), body.get('fiyat_40hc'))

        with transaction.atomic():
            values = {
                # A single-entry submission is independent from the automatic
                # destination rows. Its own negative key keeps its supplier
                # offer separate when the destination and period are repeated.
                'destination_id': None,
                'destinasyon': (body.get('destinasyon') or '').strip(),
                'ulke': (body.get('ulke') or '').strip(),
                'donem': (body.get('donem') or '').strip(),
                'ozel_not': body.get('ozel_not') or None,
            }
            instance = NavlunFiyatlari.objects.create(**values)
            instance.destination_id = -instance.id
            instance.save(update_fields=['destination_id'])
            update_supplier_columns(instance, kod, body, f20, f40, blank_only=False)
            instance.refresh_from_db()
            log_change(
                request,
                'create',
                'navlun_fiyatlari',
                instance.id,
                None,
                row_to_dict(instance),
                'Tekil navlun kaydı eklendi',
            )
            message = 'Yeni kayıt başarıyla eklendi!'

        return api_response(True, message)
    except Exception as exc:
        return api_response(False, str(exc), status=500)


@csrf_exempt
def bulk_save_navlun(request):
    if request.method != 'POST':
        return method_not_allowed()

    body = parse_json_body(request)
    try:
        suppliers = active_suppliers()
        all_supplier_kods = [supplier.tedarikci_kodu for supplier in suppliers]

        user = request_user(request)
        kod = (body.get('tedarikci_kodu') or '').strip().lower()
        if not user['is_admin']:
            kod = user['tedarikci_kodu']
        if not kod or kod not in all_supplier_kods:
            return api_response(False, 'Geçersiz tedarikçi', status=403)

        success_count = 0
        saved_ids = []
        with transaction.atomic():
            for item in body.get('records', []):
                has_value = (
                    item.get('line_adi') or item.get('aktarma_limani') or item.get('transit_sure') or item.get('free_time')
                    or item.get('para_birimi') or item.get('ic_nakliye_dahil')
                    or item.get('fiyat_20dc') is not None or item.get('fiyat_40hc') is not None
                )
                if not has_value:
                    continue

                f20, f40 = apply_interest_for_supplier(kod, item.get('donem'), item.get('para_birimi') or '', item.get('fiyat_20dc'), item.get('fiyat_40hc'))

                record_id = item.get('id')
                instance = NavlunFiyatlari.objects.filter(id=record_id).first() if record_id else None
                if not instance:
                    destination_id = item.get('destination_id')
                    instance = NavlunFiyatlari.objects.filter(
                        destination_id=destination_id,
                        donem=(item.get('donem') or '').strip(),
                    ).first() if destination_id else None

                if instance:
                    old_row = row_to_dict(instance)
                    update_supplier_columns(instance, kod, item, f20, f40, blank_only=not user['is_admin'])
                    instance.refresh_from_db()
                    log_change(
                        request,
                        'update',
                        'navlun_fiyatlari',
                        instance.id,
                        old_row,
                        row_to_dict(instance),
                        'Toplu teklif kaydı güncellendi',
                    )
                    saved_ids.append(instance.id)
                else:
                    values = {
                        'destination_id': item.get('destination_id'),
                        'destinasyon': (item.get('destinasyon') or '').strip(),
                        'ulke': (item.get('ulke') or '').strip(),
                        'donem': (item.get('donem') or '').strip(),
                    }
                    instance = NavlunFiyatlari.objects.create(**values)
                    update_supplier_columns(instance, kod, item, f20, f40, blank_only=False)
                    instance.refresh_from_db()
                    log_change(
                        request,
                        'create',
                        'navlun_fiyatlari',
                        instance.id,
                        None,
                        row_to_dict(instance),
                        'Toplu teklif kaydı eklendi',
                    )
                    saved_ids.append(instance.id)
                success_count += 1

        return api_response(True, f'{success_count} adet kayıt başarıyla eklendi/güncellendi!', {
            'saved_count': success_count,
            'saved_ids': saved_ids,
        })
    except Exception as exc:
        return api_response(False, str(exc), status=500)
