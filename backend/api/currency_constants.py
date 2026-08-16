SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP']

SUPPORTED_CURRENCY_ROWS = [
    {'id': code, 'para_birimi_kodu': code, 'para_birimi_adi': code, 'sembol': code}
    for code in SUPPORTED_CURRENCIES
]
