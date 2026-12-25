# استقرار نسخهٔ نمایشی روی Railway

نسخهٔ نمایشی فقط ظاهر سامانه را نشان می‌دهد: بدون BigBlueButton، بدون پنل فایل و با دادهٔ ساختگی. همه‌چیز در یک پروژهٔ Railway با دو سرویس اجرا می‌شود و دیتابیس SQLite داخل کانتینر است؛ پس هر دیپلوی دوباره از نو ساخته و seed می‌شود و به Postgres یا Volume نیازی نیست.

## ۱. پروژه و سرویس‌ها

در Railway یک پروژهٔ خالی بساز و دو سرویس اضافه کن:

| سرویس | Root Directory | Public networking |
|---|---|---|
| `api` | `/backend` | خاموش |
| `web` | `/frontend` | روشن (دامنهٔ عمومی) |

هر دو سرویس را به همین ریپو (شاخهٔ `main`) وصل کن. Dockerfile هر پوشه خودش پیدا می‌شود.

## ۲. متغیرهای سرویس `api`

| متغیر | مقدار |
|---|---|
| `DEMO_MODE` | `1` |
| `DJANGO_DEBUG` | `0` |
| `DJANGO_SECRET_KEY` | یک رشتهٔ تصادفی بلند |
| `DJANGO_ALLOWED_HOSTS` | `darsjo.qqsp.ir,.up.railway.app` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://darsjo.qqsp.ir` |
| `PUBLIC_BASE_URL` | `https://darsjo.qqsp.ir` |
| `CAPTCHA_ENABLED` | `0` |
| `FILES_ROOT` | `/data/files` |
| `MEDIA_ROOT` | `/data/media` |
| `WEB_CONCURRENCY` | `2` (اختیاری، برای مصرف کمتر رم) |

سرویس `api` در استارت خودش `migrate` و `seed_demo --force --demo` را اجرا می‌کند و روی `$PORT` گوش می‌دهد. Healthcheck را روی `/api/health/` بگذار.

## ۳. متغیرهای سرویس `web`

| متغیر | مقدار |
|---|---|
| `INTERNAL_API_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:8000` |
| `HOSTNAME` | `0.0.0.0` |
| `PORT` | `3000` |

- پورت داخلی `api` از متغیر `PORT` خودش می‌آید؛ اگر Railway پورت دیگری به `api` داد، همان را در `INTERNAL_API_URL` بگذار.
- `INTERNAL_API_URL` هنگام **بیلد** هم لازم است، چون مقصد rewrite مسیر `/api/*` در بیلد Next ثبت می‌شود؛ Dockerfile این متغیر را به‌صورت `ARG` می‌گیرد و Railway متغیرهای سرویس را به بیلد پاس می‌دهد.
- `HOSTNAME=0.0.0.0` لازم است تا Next داخل کانتینر روی همهٔ اینترفیس‌ها گوش بدهد.
- Healthcheck سرویس `web` را روی `/login` بگذار.

## ۴. دامنه

1. در سرویس `web` → Settings → Networking → Public Networking یک دامنه بگیر.
2. در Cloudflare رکورد CNAME بساز: `darsjo` → دامنهٔ Railway، با Proxy روشن.
3. دامنه را در `DJANGO_ALLOWED_HOSTS`، `DJANGO_CSRF_TRUSTED_ORIGINS` و `PUBLIC_BASE_URL` سرویس `api` بگذار.

## ۵. هزینه و خواب

- روی `web` و `api` گزینهٔ Serverless (Settings → Deploy) را روشن کن تا بعد از بی‌کاری بخوابند.
- سقف رم هر سرویس را محدود کن (مثلاً ۴۰۰MB) و در اکانت یک Usage Limit بگذار.

## ۶. در حالت نمایشی چه چیزی شبیه‌سازی می‌شود

با `DEMO_MODE=1`:

- «شروع کلاس» و ورود دانش‌آموز/مهمان به‌جای BigBlueButton به `/demo/classroom` می‌رود؛ یک صفحهٔ نمونه از اتاق کلاس داخل فرانت‌اند.
- وضعیت «در حال برگزاری» از جلسه‌های محلی خوانده می‌شود و همگام‌سازی ضبط‌ها با BBB انجام نمی‌شود.
- ضبط‌های نمونه به همان `/demo/classroom?mode=replay` اشاره می‌کنند و لینک دانلود ندارند.
- پنل فایل و FTP غیرفعال‌اند؛ لینک پنل در صفحهٔ درس خالی می‌ماند.
- `seed_demo --force --demo` برای هر درس دو جلسهٔ پایان‌یافته و یک ضبط نمونه، برای هر معلم سه فایل نمونه و چند ورود مهمان می‌سازد.
- صفحهٔ ورود پازل امنیتی نمی‌خواهد و دکمهٔ ورود سریع با حساب‌های نمونه را نشان می‌دهد.

## ۷. اجرای محلی نسخهٔ نمایشی

```bash
# ترمینال ۱ — بک‌اند
cd backend
DEMO_MODE=1 CAPTCHA_ENABLED=0 FILES_ROOT=/tmp/darsjo-files \
  python manage.py migrate
DEMO_MODE=1 CAPTCHA_ENABLED=0 FILES_ROOT=/tmp/darsjo-files \
  python manage.py seed_demo --force --demo
DEMO_MODE=1 CAPTCHA_ENABLED=0 FILES_ROOT=/tmp/darsjo-files \
  gunicorn config.wsgi:application -b 127.0.0.1:8000 -w 2

# ترمینال ۲ — فرانت‌اند
cd frontend
npm ci
npm run dev
```

سپس `http://localhost:3000/login` را باز کن.
