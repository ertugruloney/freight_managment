export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP'];

export const SUPPORTED_CURRENCY_OPTIONS = SUPPORTED_CURRENCIES.map((code) => ({
    id: code,
    para_birimi_kodu: code,
}));
