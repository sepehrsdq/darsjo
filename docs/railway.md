# استقرار نسخهٔ نمایشی روی Railway

نسخهٔ نمایشی فقط ظاهر سامانه را نشان می‌دهد: بدون BigBlueButton، بدون پنل فایل و با دادهٔ ساختگی. همه‌چیز در یک پروژهٔ Railway با دو سرویس اجرا می‌شود و دیتابیس SQLite داخل کانتینر است؛ پس هر دیپلوی دوباره از نو ساخته و seed می‌شود و به Postgres یا Volume نیازی نیست.

## ۱. پروژه و سرویس‌ها

در Railway یک پروژهٔ خالی بساز و دو سرویس اضافه کن:

| سرویس | Root Directory | Public networking |
|---|---|---|
| `api` | `/backend` | خاموش |
| `web` | `/frontend` | روشن (دامنهٔ عمومی) |

هر دو سرویس را به همین ریپو (شاخهٔ `main`) وصل کن. **حتماً Root Directory هر سرویس را تنظیم کن**؛ اگر خالی بماند Railway از ریشهٔ ریپو با Railpack بیلد می‌گیرد و با خطای «Railpack could not determine how to build the app» شکست می‌خورد. با تنظیم Root Directory، فایل `railway.json` همان پوشه بیلدر Dockerfile را انتخاب می‌کند و Dockerfile خودش را پیدا می‌کند.

در سرویسی که از قبل ساخته شده: Settings → Source → Root Directory را عوض کن و نام سرویس را هم `api` (یا `web`) بگذار تا بعداً اشتباه نشود.

## ۲. متغیرهای سرویس `api`

| متغیر | مقدار |
|---|---|
| `DEMO_MODE` | `1` |
| `DJANGO_DEBUG` | `0` |
| `DJANGO_SECRET_KEY` | یک رشتهٔ تصادفی بلند |
| `DJANGO_ALLOWED_HOSTS` | `darsjo.qqsp.ir,.up.railway.app,.railway.internal` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://darsjo.qqsp.ir,https://*.up.railway.app` |
| `PUBLIC_BASE_URL` | `https://darsjo.qqsp.ir` |
| `CAPTCHA_ENABLED` | `0` |
| `PORT` | `8000` |
| `FILES_ROOT` | `/data/files` |
| `MEDIA_ROOT` | `/data/media` |
| `WEB_CONCURRENCY` | `2` (اختیاری، برای مصرف کمتر رم) |

سرویس `api` در استارت خودش `migrate` و `seed_demo --force --demo` را اجرا می‌کند و روی `$PORT` (همان `8000`) گوش می‌دهد. Healthcheck در `railway.json` روی `/api/health` تنظیم شده است. دامنهٔ عمومی برای `api` لازم نیست؛ فقط Private Networking را روشن بگذار (`*.railway.internal`).

- `DJANGO_CSRF_TRUSTED_ORIGINS` دامنهٔ `*.up.railway.app` را هم دارد تا قبل از وصل‌شدن `darsjo.qqsp.ir` بشود روی دامنهٔ موقت Railway هم وارد شد.
- `.railway.internal` را حتماً در `DJANGO_ALLOWED_HOSTS` بگذار: پروکسی Next هنگام rewrite هدر Host را به آدرس داخلی API (`http://<api>.railway.internal:8000`) عوض می‌کند و بدون این مقدار، همهٔ درخواست‌های `/api/*` از بک‌اند `400 Bad Request` می‌گیرند.

## ۳. متغیرهای سرویس `web`

| متغیر | مقدار |
|---|---|
| `INTERNAL_API_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:8000` |
| `HOSTNAME` | `0.0.0.0` |
| `PORT` | `3000` |

- پورت داخلی `api` همان `PORT=8000` سرویس `api` است؛ اگر عوضش کردی، `INTERNAL_API_URL` را هم با همان پورت بگذار.
- `INTERNAL_API_URL` هنگام **بیلد** هم لازم است، چون مقصد rewrite مسیر `/api/*` در بیلد Next ثبت می‌شود؛ Dockerfile این متغیر را به‌صورت `ARG` می‌گیرد و Railway متغیرهای سرویس را به بیلد پاس می‌دهد. بعد از عوض‌کردن این متغیر باید دوباره دیپلوی کنی.
- `HOSTNAME=0.0.0.0` لازم است تا Next داخل کانتینر روی همهٔ اینترفیس‌ها گوش بدهد.
- Healthcheck در `railway.json` روی `/login` تنظیم شده است.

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
- سرویس واقعی پنل فایل و FTP بالا نمی‌آید؛ به‌جایش صفحهٔ `/demo/files` نمونهٔ ظاهر پنل فایل (پوشه‌ها، فایل‌ها، فضای مصرفی و دکمه‌های غیرفعال) را نشان می‌دهد و دکمهٔ «سامانهٔ فایل» صفحهٔ درس به همان صفحه می‌رود. نوار پایین صفحه هم لینک مستقیم «اتاق کلاس نمونه» و «پنل فایل نمونه» را دارد.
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

## ۸. رفع اشکال

- **«Railpack could not determine how to build the app» یا «Script start.sh not found»:** یعنی سرویس از ریشهٔ ریپو بیلد شده و Root Directory تنظیم نشده. Settings → Source → Root Directory را روی `/backend` (برای `api`) یا `/frontend` (برای `web`) بگذار؛ وجود `railway.json` در همان پوشه بیلدر Dockerfile را اجباری می‌کند.
- **Build succeeded ولی صفحه ۵۰۲ یا خطای اتصال به API:** مقدار `INTERNAL_API_URL` را چک کن؛ باید `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:8000` باشد و سرویس `api` هم روی همان پورت گوش بدهد. بعد از اصلاح متغیر، سرویس `web` را دوباره دیپلوی کن تا بیلد با آدرس جدید انجام شود.
- **همهٔ `/api/*` خطای `400 Bad Request` می‌دهند (و پازل امنیتی صفحهٔ ورود خطا می‌گیرد):** یعنی Host داخلی API در `DJANGO_ALLOWED_HOSTS` نیست. مقدار آن باید هر سه را داشته باشد: `darsjo.qqsp.ir,.up.railway.app,.railway.internal`. بعد از ذخیره صبر کن تا سرویس `api` دوباره دیپلوی شود.
- **ورود با خطای CSRF (۴۰۳):** دامنه‌ای که در مرورگر باز کرده‌ای باید در `DJANGO_CSRF_TRUSTED_ORIGINS` باشد (مثلاً `https://darsjo.qqsp.ir` یا `https://*.up.railway.app`).
