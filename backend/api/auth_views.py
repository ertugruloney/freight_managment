import hashlib

from django.contrib.auth import authenticate
from django.views.decorators.csrf import csrf_exempt

from .models import Tedarikci
from .responses import api_response, method_not_allowed, parse_json_body


@csrf_exempt
def login(request):
    if request.method != 'POST':
        return method_not_allowed()

    body = parse_json_body(request)
    username = str(body.get('username', '')).strip()
    password = str(body.get('password', ''))

    admin_user = authenticate(request, username=username, password=password)
    if admin_user and admin_user.is_active:
        if admin_user.is_staff or admin_user.is_superuser:
            return api_response(True, 'Admin girişi başarılı', {
                'id': admin_user.id,
                'tedarikci_adi': admin_user.get_full_name() or admin_user.username,
                'tedarikci_kodu': 'admin',
                'username': admin_user.username,
                'is_admin': True,
            })
        return api_response(False, 'Bu Django kullanıcısına Staff veya Superuser yetkisi verilmemiş.', status=403)

    password_hash = hashlib.sha256(password.encode()).hexdigest()
    result = (
        Tedarikci.objects
        .filter(username__iexact=username.lower(), aktif=1)
        .filter(password__in=[password, password_hash])
        .first()
    )
    if result:
        return api_response(True, 'Giriş başarılı', {
            'id': result.id,
            'tedarikci_adi': result.tedarikci_adi,
            'tedarikci_kodu': result.tedarikci_kodu,
            'is_admin': False,
        })
    return api_response(False, 'Hatalı kullanıcı adı veya şifre!', status=401)
