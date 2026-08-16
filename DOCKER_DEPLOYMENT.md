# Docker ile Kurulum

## 1. Ortam dosyasını hazırlayın

```bash
cp .env.example .env
```

`.env` içindeki domain, gizli anahtar ve ilk admin şifresini değiştirin. `.env` dosyasını kaynak kod deposuna göndermeyin.

## 2. Sistemi başlatın

```bash
docker compose up -d --build
```

Uygulama `http://SUNUCU_IP` veya tanımladığınız domain üzerinden açılır. Django Admin `/admin/` adresindedir.

## 3. Durumu ve logları kontrol edin

```bash
docker compose ps
docker compose logs -f backend
docker compose logs -f frontend
```

## 4. Güncelleme

```bash
docker compose up -d --build
```

## 5. Yedekleme

SQLite veritabanı `navlun_data` Docker volume'unda saklanır:

```bash
docker compose exec backend python -c "import shutil; shutil.copy2('/data/navlun_fiyatlari.db', '/data/navlun_fiyatlari.backup.db')"
```

Volume'u silen `docker compose down -v` komutunu kullanmayın; `-v` veritabanını da siler.

## HTTPS

Public sunucuda Nginx'in önüne HTTPS sağlayan bir reverse proxy (ör. Caddy, Traefik veya sunucu Nginx'i) koyun ve domaini container'ın 80 portuna yönlendirin.
