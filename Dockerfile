# Backend API. Built from the repo root so hosts like Render can use it directly.
FROM postgres:18-trixie AS postgres-client
FROM python:3.12-slim-trixie

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# Install the matching PostgreSQL client only. The server stays on the database host.
COPY --from=postgres-client /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc /usr/share/keyrings/pgdg.asc
RUN echo 'deb [signed-by=/usr/share/keyrings/pgdg.asc] https://apt.postgresql.org/pub/repos/apt trixie-pgdg main' > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update -o APT::Update::Error-Mode=any \
    && apt-get install -y --no-install-recommends postgresql-client-18 \
    && pg_dump --version && pg_restore --version \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .
COPY .github/backup-recipient.txt ./backup-recipient.txt
RUN useradd --create-home aegentix
USER aegentix

EXPOSE 8000
# Apply database migrations, then start the API (which also runs the test worker).
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
