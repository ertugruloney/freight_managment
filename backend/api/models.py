from django.db import models


class AuditLog(models.Model):
    created_at = models.TextField(blank=True, null=True)
    user_id = models.TextField(blank=True, null=True)
    supplier_code = models.TextField(blank=True, null=True)
    is_admin = models.IntegerField(default=0, blank=True, null=True)
    action = models.TextField()
    table_name = models.TextField()
    record_id = models.TextField(blank=True, null=True)
    old_values = models.TextField(blank=True, null=True)
    new_values = models.TextField(blank=True, null=True)
    description = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'audit_log'


class Donem(models.Model):
    donem = models.TextField()
    yil = models.IntegerField()
    ay = models.IntegerField()
    olusturma_tarihi = models.DateTimeField(blank=True, null=True)
    faiz = models.FloatField(default=0, blank=True, null=True)
    para_birimi_kodu = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'donem'


class Done(models.Model):
    donem = models.TextField()
    done_durumu = models.TextField(default='Beklemede', blank=True, null=True)
    notlar = models.TextField(blank=True, null=True)
    olusturma_tarihi = models.DateTimeField(blank=True, null=True)
    guncelleme_tarihi = models.DateTimeField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'done'


class Line(models.Model):
    line_adi = models.TextField()

    class Meta:
        managed = False
        db_table = 'line'


class ParaBirimi(models.Model):
    para_birimi_kodu = models.TextField()
    para_birimi_adi = models.TextField()
    sembol = models.TextField(blank=True, null=True)
    olusturma_tarihi = models.DateTimeField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'para_birimi'


class Tedarikci(models.Model):
    tedarikci_adi = models.TextField()
    tedarikci_kodu = models.TextField()
    aktif = models.IntegerField(default=1, blank=True, null=True)
    sira_no = models.IntegerField(default=0, blank=True, null=True)
    olusturma_tarihi = models.DateTimeField(blank=True, null=True)
    guncelleme_tarihi = models.DateTimeField(blank=True, null=True)
    tl_ile_odeme = models.IntegerField(default=0, blank=True, null=True)
    username = models.TextField(blank=True, null=True)
    password = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'tedarikci'


class DestinationDefault(models.Model):
    destinasyon = models.TextField()
    ulke = models.TextField()
    line_adi = models.TextField(blank=True, null=True)
    aktarma_limani = models.TextField(blank=True, null=True)
    transit_sure = models.TextField(blank=True, null=True)
    free_time = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'destination_default'


class Lokasyon(models.Model):
    destinasyon = models.TextField()
    ulke = models.TextField()

    class Meta:
        managed = False
        db_table = 'lokasyon'


class SevkiyatTedarikci(models.Model):
    tedarikci_adi = models.TextField()

    class Meta:
        managed = False
        db_table = 'sevkiyat_tedarikci'


class NavlunTeklif(models.Model):
    destination_id = models.IntegerField(blank=True, null=True)
    donem = models.TextField()
    tedarikci_kodu = models.TextField()
    destinasyon = models.TextField()
    ulke = models.TextField()
    line_adi = models.TextField(blank=True, null=True)
    aktarma_limani = models.TextField(blank=True, null=True)
    transit_sure = models.TextField(blank=True, null=True)
    free_time = models.TextField(blank=True, null=True)
    para_birimi = models.TextField(blank=True, null=True)
    fiyat_20dc = models.FloatField(blank=True, null=True)
    fiyat_40hc = models.FloatField(blank=True, null=True)
    ic_nakliye_dahil = models.TextField(blank=True, null=True)
    ozel_not = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'navlun_teklif'
        constraints = [
            models.UniqueConstraint(
                fields=['destination_id', 'donem', 'tedarikci_kodu', 'line_adi'],
                name='uq_navlun_teklif_destination_period_supplier_line',
            ),
        ]


class NavlunFiyatlari(models.Model):
    destination_id = models.IntegerField(blank=True, null=True)
    sayfa_adi = models.TextField(blank=True, null=True)
    destinasyon = models.TextField(blank=True, null=True)
    ulke = models.TextField(blank=True, null=True)
    donem = models.TextField(blank=True, null=True)

    dsv_free_time = models.TextField(blank=True, null=True)
    dsv_transit_sure = models.TextField(blank=True, null=True)
    dsv_line_adi = models.TextField(blank=True, null=True)
    dsv_aktarma_limani = models.TextField(blank=True, null=True)
    dsv_20dc = models.FloatField(blank=True, null=True)
    dsv_40hc = models.FloatField(blank=True, null=True)

    link_free_time = models.TextField(blank=True, null=True)
    link_transit_sure = models.TextField(blank=True, null=True)
    link_line_adi = models.TextField(blank=True, null=True)
    link_aktarma_limani = models.TextField(blank=True, null=True)
    link_20dc = models.FloatField(blank=True, null=True)
    link_40hc = models.FloatField(blank=True, null=True)

    ozel_not = models.TextField(blank=True, null=True)
    ozel_not_2 = models.TextField(blank=True, null=True)
    dsv_20dc_hesaplanan = models.TextField(blank=True, null=True)
    dsv_40hc_hesaplanan = models.TextField(blank=True, null=True)
    link_20dc_hesaplanan = models.TextField(blank=True, null=True)
    link_40hc_hesaplanan = models.TextField(blank=True, null=True)

    detention = models.FloatField(default=0, blank=True, null=True)
    demurage = models.FloatField(default=0, blank=True, null=True)
    detention_demurage_toplam = models.FloatField(default=0, blank=True, null=True)
    dsv_detention = models.FloatField(default=0, blank=True, null=True)
    dsv_demurage = models.FloatField(default=0, blank=True, null=True)
    link_detention = models.FloatField(default=0, blank=True, null=True)
    link_demurage = models.FloatField(default=0, blank=True, null=True)

    dsv_para_birimi = models.TextField(blank=True, null=True)
    link_para_birimi = models.TextField(blank=True, null=True)

    t3_line_adi = models.TextField(blank=True, null=True)
    t3_aktarma_limani = models.TextField(blank=True, null=True)
    t3_transit_sure = models.TextField(blank=True, null=True)
    t3_20dc = models.FloatField(blank=True, null=True)
    t3_40hc = models.FloatField(blank=True, null=True)
    t3_detention = models.FloatField(blank=True, null=True)
    t3_demurage = models.FloatField(blank=True, null=True)
    t3_para_birimi = models.TextField(blank=True, null=True)
    t3_free_time = models.TextField(blank=True, null=True)

    psg_line_adi = models.TextField(blank=True, null=True)
    psg_aktarma_limani = models.TextField(blank=True, null=True)
    psg_transit_sure = models.TextField(blank=True, null=True)
    psg_20dc = models.FloatField(blank=True, null=True)
    psg_40hc = models.FloatField(blank=True, null=True)
    psg_free_time = models.TextField(blank=True, null=True)
    psg_para_birimi = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'navlun_fiyatlari'


class GerceklesenSevkiyat(models.Model):
    yil = models.IntegerField()
    hafta = models.IntegerField()
    sevkiyat_tarihi = models.TextField(blank=True, null=True)
    siparis_numarasi = models.TextField(blank=True, null=True)
    fatura_numarasi = models.TextField(blank=True, null=True)
    musteri_adi = models.TextField(blank=True, null=True)
    tasima_yolu = models.TextField(blank=True, null=True)
    yuk_tipi = models.TextField(blank=True, null=True)
    teslim_sekli = models.TextField(blank=True, null=True)
    destinasyon = models.TextField()
    ulke = models.TextField(blank=True, null=True)
    tedarikci_kodu = models.TextField(blank=True, null=True)
    tedarikci_adi = models.TextField(blank=True, null=True)
    line_adi = models.TextField(blank=True, null=True)
    konteyner_tipi = models.TextField(blank=True, null=True)
    konteyner_adedi = models.IntegerField(default=1)
    birim_fiyat = models.FloatField(blank=True, null=True)
    para_birimi = models.TextField(blank=True, null=True)
    ic_nakliye_dahil = models.TextField(blank=True, null=True)
    notlar = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'gerceklesen_sevkiyat'
