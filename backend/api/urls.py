from django.urls import path

from . import auth_views, currency_views, location_views, management_views, navlun_views, shipment_supplier_views, shipment_views


urlpatterns = [
    path('auth/login', auth_views.login),
    path('auth/login/', auth_views.login),

    path('navlun', navlun_views.navlun_root),
    path('navlun/', navlun_views.navlun_root),
    path('navlun/update', navlun_views.update_navlun_fiyatlari),
    path('navlun/update/', navlun_views.update_navlun_fiyatlari),
    path('navlun/add', navlun_views.add_new_navlun),
    path('navlun/add/', navlun_views.add_new_navlun),
    path('navlun/bulk_save', navlun_views.bulk_save_navlun),
    path('navlun/bulk_save/', navlun_views.bulk_save_navlun),
    path('navlun/delete', navlun_views.delete_navlun_teklif),
    path('navlun/delete/', navlun_views.delete_navlun_teklif),
    path('navlun/delete-record', navlun_views.delete_navlun_kayit),
    path('navlun/delete-record/', navlun_views.delete_navlun_kayit),

    path('management/donem/bulk/faiz', management_views.update_periods_bulk),
    path('management/donem/bulk/faiz/', management_views.update_periods_bulk),
    path('management/destinasyon/update', management_views.update_destination),
    path('management/destinasyon/update/', management_views.update_destination),
    path('management/destinasyon/bulk', management_views.update_destinations_bulk),
    path('management/destinasyon/bulk/', management_views.update_destinations_bulk),
    path('management/destinasyon/delete', management_views.delete_destination),
    path('management/destinasyon/delete/', management_views.delete_destination),
    path('management/table/<str:table_name>/<int:record_id>', management_views.management_detail),
    path('management/table/<str:table_name>/<int:record_id>/', management_views.management_detail),
    path('management/<str:table_name>', management_views.management_collection),
    path('management/<str:table_name>/', management_views.management_collection),

    path('currency/rates', currency_views.get_currency_rates),
    path('currency/rates/', currency_views.get_currency_rates),

    path('shipments', shipment_views.shipments_collection),
    path('shipments/', shipment_views.shipments_collection),
    path('shipments/bulk-import', shipment_views.shipments_bulk_import),
    path('shipments/bulk-import/', shipment_views.shipments_bulk_import),
    path('shipments/<int:record_id>', shipment_views.shipment_detail),
    path('shipments/<int:record_id>/', shipment_views.shipment_detail),

    path('locations', location_views.locations_collection),
    path('locations/', location_views.locations_collection),
    path('locations/<int:record_id>', location_views.location_detail),
    path('locations/<int:record_id>/', location_views.location_detail),

    path('shipment-suppliers', shipment_supplier_views.suppliers_collection),
    path('shipment-suppliers/', shipment_supplier_views.suppliers_collection),
    path('shipment-suppliers/<int:record_id>', shipment_supplier_views.supplier_detail),
    path('shipment-suppliers/<int:record_id>/', shipment_supplier_views.supplier_detail),
]
