from datetime import datetime, timedelta

import requests
import yfinance as yf
from django.views.decorators.csrf import csrf_exempt

from .currency_constants import SUPPORTED_CURRENCIES
from .responses import api_response, method_not_allowed


def get_currencyapi_kur(kod, days=60):
    try:
        end_date = datetime.now()
        start_date = end_date - timedelta(days=days)
        start_date_str = start_date.strftime('%Y-%m-%d')

        url_bugun = f'https://api.exchangerate.host/latest?base={kod}&symbols=TRY'
        url_gecmis = f'https://api.exchangerate.host/{start_date_str}?base={kod}&symbols=TRY'

        kur_bugun = None
        response_bugun = requests.get(url_bugun, timeout=10)
        if response_bugun.status_code == 200:
            data = response_bugun.json()
            if data.get('success'):
                kur_bugun = data.get('rates', {}).get('TRY')

        kur_gecmis = None
        response_gecmis = requests.get(url_gecmis, timeout=10)
        if response_gecmis.status_code == 200:
            data = response_gecmis.json()
            if data.get('success'):
                kur_gecmis = data.get('rates', {}).get('TRY')

        if kur_bugun and kur_gecmis:
            return {'success': True, 'bugun': kur_bugun, 'gecmis': kur_gecmis, 'degisim': ((kur_bugun - kur_gecmis) / kur_gecmis) * 100}
        return {'success': False, 'bugun': kur_bugun, 'gecmis': None, 'degisim': None}
    except Exception:
        return {'success': False, 'bugun': None, 'gecmis': None, 'degisim': None}


@csrf_exempt
def get_currency_rates(request):
    if request.method != 'GET':
        return method_not_allowed()

    para_birimleri = SUPPORTED_CURRENCIES

    end_date = datetime.now()
    start_date = end_date - timedelta(days=60)
    ticker_mapping = {
        'USD': 'USDTRY=X',
        'EUR': 'EURTRY=X',
        'GBP': 'GBPTRY=X',
    }
    sonuclar = []

    for kod in para_birimleri:
        ticker = ticker_mapping.get(kod, f'{kod}TRY=X')
        success = False
        try:
            end_date_plus = end_date + timedelta(days=1)
            data = yf.download(ticker, start=start_date.strftime('%Y-%m-%d'), end=end_date_plus.strftime('%Y-%m-%d'), progress=False, timeout=10)
            if not data.empty:
                close_col = data['Close'] if 'Close' in data.columns else data.iloc[:, 0]
                close_col_clean = close_col.dropna()
                if len(close_col_clean) > 0:
                    start_val = float(close_col_clean.iloc[0])
                    curr_val = float(close_col_clean.iloc[-1])
                    if start_val > 0 and curr_val > 0:
                        change_percent = ((curr_val - start_val) / start_val) * 100
                        sonuclar.append({
                            'para_birimi': kod,
                            'bugun': round(curr_val, 4),
                            'gecmis': round(start_val, 4),
                            'degisim': round(change_percent, 2),
                            'durum': 'Artış' if change_percent > 0 else 'Azalış',
                        })
                        success = True
        except Exception:
            pass

        if not success:
            api_res = get_currencyapi_kur(kod)
            if api_res['success']:
                sonuclar.append({
                    'para_birimi': kod,
                    'bugun': round(api_res['bugun'], 4),
                    'gecmis': round(api_res['gecmis'], 4),
                    'degisim': round(api_res['degisim'], 2),
                    'durum': 'Artış' if api_res['degisim'] > 0 else 'Azalış',
                })
            else:
                sonuclar.append({
                    'para_birimi': kod,
                    'bugun': round(api_res['bugun'], 4) if api_res['bugun'] else None,
                    'gecmis': None,
                    'degisim': None,
                    'durum': 'Veri Yok',
                })

    return api_response(True, 'Kurlar çekildi', sonuclar)
