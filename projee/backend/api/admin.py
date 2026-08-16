from django.contrib import admin

from .models import (
    AuditLog,
    DestinationDefault,
    Done,
    Donem,
    GerceklesenSevkiyat,
    Line,
    Lokasyon,
    NavlunFiyatlari,
    NavlunTeklif,
    ParaBirimi,
    SevkiyatTedarikci,
    Tedarikci,
)


@admin.register(Tedarikci)
class TedarikciAdmin(admin.ModelAdmin):
    list_display = ('id', 'tedarikci_adi', 'tedarikci_kodu', 'aktif', 'username')
    search_fields = ('tedarikci_adi', 'tedarikci_kodu', 'username')
    list_filter = ('aktif',)


@admin.register(Lokasyon)
class LokasyonAdmin(admin.ModelAdmin):
    list_display = ('id', 'destinasyon', 'ulke')
    search_fields = ('destinasyon', 'ulke')


@admin.register(DestinationDefault)
class DestinationDefaultAdmin(admin.ModelAdmin):
    list_display = ('id', 'destinasyon', 'ulke', 'line_adi', 'aktarma_limani', 'transit_sure', 'free_time')
    search_fields = ('destinasyon', 'ulke', 'line_adi')


@admin.register(SevkiyatTedarikci)
class SevkiyatTedarikciAdmin(admin.ModelAdmin):
    list_display = ('id', 'tedarikci_adi')
    search_fields = ('tedarikci_adi',)


@admin.register(GerceklesenSevkiyat)
class GerceklesenSevkiyatAdmin(admin.ModelAdmin):
    list_display = ('id', 'yil', 'hafta', 'siparis_numarasi', 'musteri_adi', 'destinasyon', 'tedarikci_adi', 'konteyner_tipi', 'konteyner_adedi')
    search_fields = ('siparis_numarasi', 'fatura_numarasi', 'musteri_adi', 'destinasyon', 'ulke', 'tedarikci_adi')
    list_filter = ('yil', 'hafta', 'tasima_yolu', 'yuk_tipi', 'teslim_sekli', 'konteyner_tipi')


@admin.register(NavlunTeklif)
class NavlunTeklifAdmin(admin.ModelAdmin):
    list_display = ('id', 'donem', 'tedarikci_kodu', 'destinasyon', 'ulke', 'line_adi', 'fiyat_20dc', 'fiyat_40hc', 'para_birimi')
    search_fields = ('donem', 'tedarikci_kodu', 'destinasyon', 'ulke', 'line_adi')
    list_filter = ('donem', 'tedarikci_kodu', 'para_birimi')


@admin.register(NavlunFiyatlari)
class NavlunFiyatlariAdmin(admin.ModelAdmin):
    list_display = ('id', 'donem', 'destinasyon', 'ulke')
    search_fields = ('donem', 'destinasyon', 'ulke')
    list_filter = ('donem',)


@admin.register(Donem)
class DonemAdmin(admin.ModelAdmin):
    list_display = ('id', 'donem', 'yil', 'ay', 'faiz', 'para_birimi_kodu')
    list_filter = ('yil', 'ay')


@admin.register(Line)
class LineAdmin(admin.ModelAdmin):
    list_display = ('id', 'line_adi')
    search_fields = ('line_adi',)


admin.site.register(ParaBirimi)
admin.site.register(Done)
admin.site.register(AuditLog)

admin.site.site_header = 'Navlun Yönetimi'
admin.site.site_title = 'Navlun Admin'
admin.site.index_title = 'Yönetim Paneli'
