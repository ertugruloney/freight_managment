import os

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'django_backend.settings')

import django

django.setup()

from django.contrib.auth import get_user_model


username = os.environ['DJANGO_SUPERUSER_USERNAME']
password = os.environ['DJANGO_SUPERUSER_PASSWORD']
email = os.environ.get('DJANGO_SUPERUSER_EMAIL', 'admin@example.com')

User = get_user_model()
user, _created = User.objects.get_or_create(
    username=username,
    defaults={'email': email, 'is_staff': True, 'is_superuser': True},
)
user.email = email
user.is_active = True
user.is_staff = True
user.is_superuser = True
user.set_password(password)
user.save()
print(f'Ensured Django superuser: {username}')
