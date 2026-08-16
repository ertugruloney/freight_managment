import json

from django.http import JsonResponse


def api_response(success=True, message='', data=None, status=200):
    payload = {
        'success': success,
        'message': message,
        'data': data,
    }
    return JsonResponse(payload, status=status, json_dumps_params={'ensure_ascii': False})


def parse_json_body(request):
    if not request.body:
        return {}
    return json.loads(request.body.decode('utf-8'))


def method_not_allowed():
    return api_response(False, 'Method not allowed', status=405)
