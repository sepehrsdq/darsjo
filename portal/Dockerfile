FROM node:22-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    FILES_ROOT=/data/files \
    BACKUP_ROOT=/data/backup \
    UPLOAD_TMP=/data/uploads

# PostgreSQL is only used by the throwaway demo database inside the container
# (see docker-entrypoint.sh); an external DATABASE_URL is still respected.
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql postgresql-client \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY . .

RUN groupadd --system --gid 1500 darsjo \
    && useradd --system --uid 1500 --gid darsjo --home-dir /app --shell /usr/sbin/nologin darsjo \
    && mkdir -p /data/files /data/backup /data/uploads \
    && chown -R darsjo:darsjo /app /data
USER darsjo

EXPOSE 8080
# Railway demo: start embedded PostgreSQL (or use DATABASE_URL), recreate the
# demo accounts/files, then serve. Production runs its own process on
# 127.0.0.1:8190 and does not use this CMD.
CMD ["sh", "/app/docker-entrypoint.sh"]
