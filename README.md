# Freight Rate Management System

A web application for collecting, comparing, and managing freight quotations and completed shipments. It provides separate workflows for administrators and suppliers, with a React dashboard backed by a Django REST-style API and SQLite database.

## Features

- Role-based login for administrators and suppliers
- Freight quotation entry through single-record and bulk-grid forms
- Side-by-side supplier rate comparison for 20DC and 40HC containers
- Destination, country, carrier line, supplier, period, and currency management
- Freight rate filters, search, inline editing, and bulk saving
- Completed shipment tracking by year and week
- Shipment import/export support with Excel-compatible tooling
- Currency-rate endpoint and audit logging
- Django admin interface at `/admin/`
- Docker deployment with Nginx reverse proxy and persistent SQLite storage

## Tech Stack

- **Frontend:** React, Vite, React Router, Axios, ExcelJS, Lucide
- **Backend:** Django, Gunicorn, Pandas, Requests, yfinance
- **Database:** SQLite
- **Deployment:** Docker Compose and Nginx

## Project Structure

```text
.
├── backend/                 # Django project and API
│   ├── api/                 # Authentication, freight, shipment and lookup endpoints
│   ├── django_backend/      # Django configuration
│   ├── bootstrap_db.py      # Creates legacy/unmanaged application tables when missing
│   └── requirements.txt
├── frontend/                # React + Vite application
│   └── src/
├── docker-compose.yml
├── start.sh                 # Local development startup script
└── navlun_fiyatlari.db      # SQLite database file
```

## Run with Docker

Docker is the recommended way to run the full application.

1. Create a `.env` file in the project root. At minimum, configure the production values below:

   ```env
   DJANGO_SECRET_KEY=replace-with-a-long-random-secret
   DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,your-domain.example
   DJANGO_CSRF_TRUSTED_ORIGINS=https://your-domain.example
   CORS_ALLOWED_ORIGIN=https://your-domain.example
   DJANGO_SUPERUSER_USERNAME=admin
   DJANGO_SUPERUSER_EMAIL=admin@example.com
   DJANGO_SUPERUSER_PASSWORD=replace-with-a-strong-password
   HTTP_PORT=80
   ```

2. Build and start the services:

   ```bash
   docker compose up -d --build
   ```

3. Open `http://localhost` (or your configured domain). The Django admin is available at `http://localhost/admin/`.

Useful commands:

```bash
docker compose ps
docker compose logs -f backend
docker compose logs -f frontend
docker compose up -d --build
```

The SQLite database is mounted from `./navlun_fiyatlari.db`, so it persists across container rebuilds. Do not run `docker compose down -v` unless you also intend to remove Docker-managed volumes.

## Run Locally

### Prerequisites

- Python 3.11 or newer
- Node.js 20 or newer
- npm

Install the backend dependencies and create the database tables:

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python bootstrap_db.py
```

In a second terminal, install the frontend dependencies:

```bash
cd frontend
npm install
```

Start both services from the project root:

```bash
chmod +x start.sh
./start.sh
```

The local URLs are:

- Frontend: `http://127.0.0.1:5173/login`
- API: `http://127.0.0.1:8000/api/`
- Django admin: `http://127.0.0.1:8000/admin/`

> `start.sh` expects the backend virtual environment at `backend/venv`. If you use a different virtual-environment name, start Django manually with `python manage.py runserver 8000` and run `npm run dev` from `frontend`.

## Configuration

The backend is configured through environment variables:

| Variable | Purpose |
| --- | --- |
| `DJANGO_SECRET_KEY` | Django secret key; change this in production. |
| `DJANGO_DEBUG` | Enables Django debug mode (`1` or `0`). |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated allowed hostnames. |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | Comma-separated trusted HTTPS origins. |
| `DJANGO_SECURE_SSL_REDIRECT` | Redirects HTTP traffic to HTTPS when set to `1`. |
| `DJANGO_SECURE_COOKIES` | Marks session and CSRF cookies as secure when set to `1`. |
| `DJANGO_DB_PATH` | Path to the SQLite database. |
| `CORS_ALLOWED_ORIGIN` | Allowed frontend origin for CORS. |
| `DJANGO_SUPERUSER_*` | Optional credentials used to create/update an initial Django admin user in Docker. |

For public deployments, use HTTPS via a reverse proxy or load balancer, set secure cookie and SSL redirect options, and never commit `.env` files or production credentials.

## API Overview

All application endpoints are prefixed with `/api/`.

| Area | Endpoint examples |
| --- | --- |
| Authentication | `POST /api/auth/login` |
| Freight rates | `GET /api/navlun/`, `POST /api/navlun/add`, `POST /api/navlun/bulk_save` |
| Currency rates | `GET /api/currency/rates` |
| Shipments | `GET, POST /api/shipments`, `POST /api/shipments/bulk-import` |
| Locations | `GET, POST /api/locations`, `PUT, DELETE /api/locations/:id` |
| Shipment suppliers | `GET, POST /api/shipment-suppliers`, `PUT, DELETE /api/shipment-suppliers/:id` |
| Management data | `/api/management/line`, `/api/management/tedarikci`, and period/destination management routes |

Authenticated frontend requests include user and supplier context headers. Consult the route definitions in `backend/api/urls.py` for the complete API surface.

## Database and Backups

The project uses SQLite. Before modifying or deploying the database, create a backup:

```bash
cp navlun_fiyatlari.db navlun_fiyatlari.backup.db
```

When using Docker, the equivalent backup command is:

```bash
docker compose exec backend python -c "import shutil; shutil.copy2('/data/navlun_fiyatlari.db', '/data/navlun_fiyatlari.backup.db')"
```

## License

No license has been specified for this repository. Add a license file before distributing or open-sourcing the project.
