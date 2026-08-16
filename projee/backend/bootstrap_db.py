import os

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'django_backend.settings')

import django

django.setup()

from django.apps import apps
from django.db import connection


existing_tables = set(connection.introspection.table_names())
for model in apps.get_app_config('api').get_models():
    table_name = model._meta.db_table
    if model._meta.managed or table_name in existing_tables:
        continue
    with connection.schema_editor() as schema_editor:
        schema_editor.create_model(model)
    existing_tables.add(table_name)
    print(f'Created application table: {table_name}')


# Unmanaged models are not altered by Django migrations. Ensure the logical
# offer key is also present on databases created before this constraint existed.
teklif_key_columns = ('destination_id', 'donem', 'tedarikci_kodu', 'line_adi')
with connection.cursor() as cursor:
    constraints = connection.introspection.get_constraints(cursor, 'navlun_teklif')

has_teklif_key = any(
    details.get('unique') and tuple(details.get('columns', ())) == teklif_key_columns
    for details in constraints.values()
)
if not has_teklif_key:
    with connection.cursor() as cursor:
        cursor.execute(
            'CREATE UNIQUE INDEX uq_navlun_teklif_destination_period_supplier_line '
            'ON navlun_teklif (destination_id, donem, tedarikci_kodu, line_adi)'
        )
    print('Created unique offer key: destination_id + donem + tedarikci_kodu + line_adi')
