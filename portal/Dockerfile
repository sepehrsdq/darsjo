FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    FILES_ROOT=/data/files \
    BACKUP_ROOT=/data/backup \
    UPLOAD_TMP=/data/uploads

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY . .

RUN addgroup -g 1500 -S darsjo \
    && adduser -u 1500 -S darsjo -G darsjo \
    && mkdir -p /data/files /data/backup /data/uploads \
    && chown -R darsjo:darsjo /app /data
USER darsjo

EXPOSE 8080
# Railway demo: recreate the demo accounts/files on each start, then serve.
# Production runs its own process on 127.0.0.1:8190 and does not use this CMD.
CMD ["sh", "-c", "if [ \"$DEMO_MODE\" = \"1\" ] || [ \"$DEMO_MODE\" = \"true\" ]; then node seed_demo.js || exit 1; fi; exec node server.js"]
