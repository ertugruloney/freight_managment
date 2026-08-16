#!/bin/bash

echo "🚀 Başlatılıyor: Navlun Fiyatları Yönetim Sistemi"

# ==========================================
# Backend
# ==========================================

echo "🐍 Backend (Django) hazırlanıyor..."

cd backend || exit 1

# Virtual environment
source venv/bin/activate

# Migration dosyalarını oluştur
echo "🔄 Migration dosyaları kontrol ediliyor..."
python manage.py makemigrations --noinput

if [ $? -ne 0 ]; then
    echo "❌ makemigrations başarısız oldu."
    exit 1
fi

# Migration'ları uygula
echo "📦 Veritabanı tabloları kontrol ediliyor..."
python manage.py migrate --noinput

if [ $? -ne 0 ]; then
    echo "❌ migrate başarısız oldu."
    exit 1
fi

# The application models map to legacy tables and are intentionally marked
# unmanaged, so Django migrations do not create them.  Create any that are
# missing before the API starts (the Docker entrypoint does the same).
python bootstrap_db.py

if [ $? -ne 0 ]; then
    echo "❌ Uygulama tabloları hazırlanamadı."
    exit 1
fi

echo "✅ Veritabanı hazır."

# Django'yu başlat
echo "🚀 Django başlatılıyor..."
python manage.py runserver 8000 &
BACKEND_PID=$!

cd ..

# ==========================================
# Frontend
# ==========================================

echo "⚛️ Frontend (React + Vite) başlatılıyor..."

cd frontend || exit 1

npm run dev &
FRONTEND_PID=$!

cd ..

# ==========================================
# Bilgilendirme
# ==========================================

echo ""
echo "✅ Tüm servisler başlatıldı."
echo "Çıkış yapmak için Ctrl+C'ye basın."
echo ""
echo "Frontend giriş: http://127.0.0.1:5173/login"
echo "Backend API:     http://127.0.0.1:8000/api/"
echo ""

# ==========================================
# Kapatma
# ==========================================

cleanup() {
    echo ""
    echo "🛑 Servisler kapatılıyor..."

    kill "$BACKEND_PID" 2>/dev/null
    kill "$FRONTEND_PID" 2>/dev/null

    echo "✅ Servisler kapatıldı."
}

trap cleanup EXIT INT TERM

wait
