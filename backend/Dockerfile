FROM python:3.12-slim

ARG PIP_INDEX_URL=https://pypi.org/simple
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_INDEX_URL=${PIP_INDEX_URL} \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_DEFAULT_TIMEOUT=60

# No apt-get here on purpose: the server cannot reliably reach deb.debian.org.
# psycopg[binary] ships its own libpq, so no system packages are required.
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --retries 5 -r requirements.txt

COPY . .

RUN useradd --system --uid 1500 --home /app darsjo \
    && mkdir -p /data/media /data/files /app/staticfiles \
    && chown -R darsjo:darsjo /app /data
USER darsjo

EXPOSE 8000
# Plain `docker run` / Railway: migrate, seed the showcase data when DEMO_MODE
# is on, then serve on $PORT. The school server's compose file overrides CMD
# with its own production command, so that deployment is unchanged.
CMD ["sh", "-c", "python manage.py migrate --noinput && if [ \"$DEMO_MODE\" = \"1\" ] || [ \"$DEMO_MODE\" = \"true\" ]; then python manage.py seed_demo --force --demo; fi && exec gunicorn config.wsgi:application -b 0.0.0.0:${PORT:-8000} -w ${WEB_CONCURRENCY:-2} -t 90"]
