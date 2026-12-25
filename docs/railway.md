# استقرار نسخهٔ نمایشی روی Railway

نسخهٔ نمایشی فقط ظاهر سامانه را نشان می‌دهد: بدون BigBlueButton، با دادهٔ ساختگی و بدون اتصال به سرور مدرسه. در یک پروژهٔ Railway سه سرویس اجرا می‌شود:

| سرویس | Root Directory | نقش | دامنه |
|---|---|---|---|
| `api` | `/backend` | Django/DRF، دیتابیس SQLite داخل کانتینر | فقط خصوصی (`*.railway.internal`) |
| `web` | `/frontend` | Next.js، پنل اصلی | `darsjo.qqsp.ir` |
| `files` | `/portal` | سامانهٔ فایل واقعی (Node.js) + PostgreSQL داخلی کانتینر | `files.darsjo.qqsp.ir` |

هر سه سرویس را به همین ریپو (شاخهٔ `main`) وصل کن. **حتماً Root Directory هر سرویس را تنظیم کن**؛ اگر خالی بماند Railway از ریشهٔ ریپو با Railpack بیلد می‌گیرد و با خطای «Railpack could not determine how to build the app» شکست می‌خورد. فایل `railway.json` هر پوشه بیلدر Dockerfile را اجباری می‌کند.

## ۱. سرویس `api` (بک‌اند LMS)

در Railway پروژهٔ خالی بساز، سرویس اول را از همین ریپو با Root Directory `/backend` اضافه کن (اسمش را `api` بگذار) و این متغیرها را بگذار:

| متغیر | مقدار |
|---|---|
| `DEMO_MODE` | `1` |
| `DJANGO_DEBUG` | `0` |
| `DJANGO_SECRET_KEY` | یک رشتهٔ تصادفی بلند |
| `DJANGO_ALLOWED_HOSTS` | `darsjo.qqsp.ir,.up.railway.app,.railway.internal` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://darsjo.qqsp.ir,https://*.up.railway.app` |
| `PUBLIC_BASE_URL` | `https://darsjo.qqsp.ir` |
| `FILES_PUBLIC_URL` | `https://files.darsjo.qqsp.ir` |
| `CAPTCHA_ENABLED` | `0` |
| `PORT` | `8000` |
| `FILES_ROOT` | `/data/files` |
| `MEDIA_ROOT` | `/data/media` |
| `WEB_CONCURRENCY` | `2` (اختیاری، برای مصرف کمتر رم) |

- سرویس `api` در استارت خودش `migrate` و `seed_demo --force --demo` را اجرا می‌کند و روی `PORT=8000` گوش می‌دهد. Healthcheck در `railway.json` روی `/api/health` تنظیم شده است. دامنهٔ عمومی برای `api` لازم نیست؛ فقط Private Networking را روشن بگذار.
- `.railway.internal` را حتماً در `DJANGO_ALLOWED_HOSTS` بگذار: پروکسی Next هنگام rewrite هدر Host را به آدرس داخلی API (`http://<api>.railway.internal:8000`) عوض می‌کند و بدون این مقدار، همهٔ درخواست‌های `/api/*` از بک‌اند `400 Bad Request` می‌گیرند (پازل ورود و تشخیص دمو هم از همین می‌شکند).
- `FILES_PUBLIC_URL` باعث می‌شود دکمهٔ «سامانهٔ فایل» صفحهٔ درس به پنل فایل واقعی روی `files.darsjo.qqsp.ir` برود. اگر خالی/پیش‌فرض بماند، به صفحهٔ نمونهٔ `/demo/files` می‌رود.
- `DJANGO_CSRF_TRUSTED_ORIGINS` دامنهٔ `*.up.railway.app` را هم دارد تا قبل از وصل‌شدن `darsjo.qqsp.ir` بشود روی دامنهٔ موقت Railway هم وارد شد.

## ۲. سرویس `web` (فرانت‌اند)

سرویس دوم را از همان ریپو با Root Directory `/frontend` اضافه کن (اسم: `web`) و بگذار Public Networking روشن باشد.

| متغیر | مقدار |
|---|---|
| `INTERNAL_API_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:8000` |
| `HOSTNAME` | `0.0.0.0` |
| `PORT` | `3000` |

- پورت داخلی `api` همان `PORT=8000` سرویس `api` است؛ اگر عوضش کردی، `INTERNAL_API_URL` را هم با همان پورت بگذار.
- `INTERNAL_API_URL` هنگام **بیلد** هم لازم است، چون مقصد rewrite مسیر `/api/*` در بیلد Next ثبت می‌شود؛ Dockerfile این متغیر را به‌صورت `ARG` می‌گیرد و Railway متغیرهای سرویس را به بیلد پاس می‌دهد. بعد از عوض‌کردن این متغیر باید دوباره دیپلوی کنی.
- `HOSTNAME=0.0.0.0` لازم است تا Next داخل کانتینر روی همهٔ اینترفیس‌ها گوش بدهد.
- Healthcheck در `railway.json` روی `/login` تنظیم شده است.
- در Settings → Networking یک دامنهٔ عمومی بگیر (موقتاً `*.up.railway.app`) تا بعد به `darsjo.qqsp.ir` وصل شود.

## ۳. سرویس `files` (سامانهٔ فایل واقعی)

1. یک سرویس جدید از همین ریپو با Root Directory `/portal` اضافه کن (اسم: `files`). فایل‌های `portal/Dockerfile` و `portal/railway.json` خودشان بیلد و healthcheck را تنظیم می‌کنند. **به سرویس Postgres جداگانه نیازی نیست.**
2. متغیرهای سرویس `files`:

| متغیر | مقدار |
|---|---|
| `DEMO_MODE` | `1` |
| `HOST` | `0.0.0.0` |
| `PORT` | `8080` |
| `FILES_ROOT` | `/data/files` |
| `BACKUP_ROOT` | `/data/backup` |
| `UPLOAD_TMP` | `/data/uploads` |
| `MAX_UPLOAD_BYTES` | `26214400` (۲۵ مگابایت) |
| `LMS_URL` | `https://darsjo.qqsp.ir` |
| `ADMIN_PASSWORD` | `Admin@1405pass` |
| `ADMIN_USERNAME` | `admin` |

- در حالت دمو اگر `DATABASE_URL` (یا `PGHOST`) نداده باشی، خود کانتینر یک PostgreSQL موقت داخل `/data/pgdata` بالا می‌آورد (`portal/docker-entrypoint.sh`) و بعد `seed_demo.js` را اجرا می‌کند. دیتابیس هر دیپلوی با فایل‌سیستم تازه از نو ساخته می‌شود؛ پس به سرویس Database در Railway نیازی نیست.
- اگر بعداً `DATABASE_URL` خارجی بدهی، همان استفاده می‌شود و Postgres داخلی روشن نمی‌شود.
- `seed_demo.js` جدول‌ها را خالی می‌کند و حساب‌های `admin` (`Admin@1405pass`) و `teacher1..4` (`Teacher@1405`) را با همان رمزهای LMS می‌سازد، برای هر معلم فایل‌های نمونه (PDF/PNG/TXT) در پوشه‌ها می‌نویسد و چند جلسهٔ ضبط‌شدهٔ نمونه در تب «جلسات و ضبط‌ها» می‌گذارد. بعد `server.js` روی `$PORT` گوش می‌دهد.
- اگر Railway در ساخت سرویس Database خطای «Failed to deploy PostgreSQL» داد، مهم نیست؛ این سرویس `files` به آن نیاز ندارد و دیتابیسش را خودش داخل کانتینر بالا می‌آورد.
- با `DEMO_MODE=1` کد امنیتی ورود لازم نیست، صفحهٔ ورود دکمه‌های «ورود سریع» مدیر و معلم را نشان می‌دهد و پشتیبان‌گیری غیرفعال است. آپلود فایل واقعاً کار می‌کند ولی فایل‌ها روی فایل‌سیستم موقت کانتینر هستند و تا دیپلوی بعدی می‌مانند (سقف ۲۵ مگابایت).
- در Settings → Networking برای `files` هم یک دامنهٔ عمومی بگیر (موقتاً `*.up.railway.app`).
- Healthcheck در `railway.json` روی `/api/health` است.

## ۴. دامنه‌ها (Cloudflare)

دو ورکر Cloudflare، یکی برای دامنهٔ اصلی و یکی برای سامانهٔ فایل:

```js
// ورکر darsjo — برای darsjo.qqsp.ir
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.hostname = "<دامنهٔ-railway-سرویس-web>.up.railway.app";
    return fetch(new Request(url, request));
  }
}
```

```js
// ورکر files-darsjo — برای files.darsjo.qqsp.ir
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.hostname = "<دامنهٔ-railway-سرویس-files>.up.railway.app";
    return fetch(new Request(url, request));
  }
}
```

برای هر ورکر در Cloudflare: **Settings → Domains & Routes → Add → Custom Domain** و ثبت دامنه (`darsjo.qqsp.ir` و `files.darsjo.qqsp.ir`). رکورد DNS و SSL خودکار ساخته می‌شود.

> اگر سرویس `files` را حذف کردی، `FILES_PUBLIC_URL` سرویس `api` را هم بردار تا دکمه‌های پنل فایل به مسیر نمونهٔ `/demo/files` برگردند.

## ۵. هزینه و خواب

- روی `web`، `api` و `files` گزینهٔ Serverless (Settings → Deploy) را روشن کن تا بعد از بی‌کاری بخوابند.
- سقف رم هر سرویس را محدود کن (مثلاً ۴۰۰MB) و در اکانت یک Usage Limit بگذار.
- چون Postgres داخل خود کانتینر `files` اجرا می‌شود، سرویس دیتابیس جداگانه‌ای در قبض نیست؛ فقط سه سرویس را داری.

## ۶. در حالت نمایشی چه چیزی شبیه‌سازی یا ساده‌سازی می‌شود

### LMS (`api` + `web`)

- «شروع کلاس» و ورود دانش‌آموز/مهمان به‌جای BigBlueButton به `/demo/classroom` می‌رود؛ یک صفحهٔ نمونه از اتاق کلاس داخل فرانت‌اند.
- وضعیت «در حال برگزاری» از جلسه‌های محلی خوانده می‌شود و همگام‌سازی ضبط‌ها با BBB انجام نمی‌شود.
- ضبط‌های نمونه به همان `/demo/classroom?mode=replay` اشاره می‌کنند و لینک دانلود ندارند.
- `seed_demo --force --demo` برای هر درس دو جلسهٔ پایان‌یافته و یک ضبط نمونه، برای هر معلم سه فایل نمونه و چند ورود مهمان می‌سازد.
- صفحهٔ ورود پازل امنیتی نمی‌خواهد و دکمهٔ ورود سریع با حساب‌های نمونه (`admin / Admin@1405pass` و `teacher1 / Teacher@1405`) را نشان می‌دهد.
- نوار پایین صفحه لینک «اتاق کلاس نمونه» و «سامانهٔ فایل» را دارد.

### سامانهٔ فایل (`files`)

- سرویس واقعی Node.js با همان UI و امکانات اصلی (پوشه‌ها، جستجو، آپلود، رسانه‌ها، جلسات و ضبط‌ها، کاربران، نمای کلی) اجرا می‌شود، ولی روی Postgres موقت داخل کانتینر خودش و با دادهٔ ساختگی.
- کد امنیتی ورود در دمو لازم نیست؛ دکمه‌های ورود سریع `admin` و `teacher1` بالای فرم هستند.
- فایل‌های هر معلم و جلسات نمونه در هر استارت دوباره ساخته می‌شوند؛ آپلود بازدیدکننده‌ها فقط تا دیپلوی بعدی می‌ماند (سقف ۲۵ مگابایت).
- FTP و پشتیبان‌گیری در دمو نیستند (دکمهٔ پشتیبان‌گیری پیام «در نسخهٔ نمایشی فعال نیست» می‌دهد).
- اگر `FILES_PUBLIC_URL` تنظیم نشده باشد، فرانت‌اند به‌جای پنل واقعی صفحهٔ شبیه‌سازی‌شدهٔ `/demo/files` را نشان می‌دهد.

## ۷. اجرای محلی نسخهٔ نمایشی

```bash
# ترمینال ۱ — بک‌اند LMS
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

برای سامانهٔ فایل هم یک Postgres محلی لازم است:

```bash
# ترمینال ۳ — سامانهٔ فایل
cd portal
npm install
DATABASE_URL=postgres://darsjo:pass@127.0.0.1:5432/darsjo_portal \
DEMO_MODE=1 FILES_ROOT=/tmp/darsjo-files-portal HOST=127.0.0.1 PORT=8090 \
  node seed_demo.js
DATABASE_URL=postgres://darsjo:pass@127.0.0.1:5432/darsjo_portal \
DEMO_MODE=1 FILES_ROOT=/tmp/darsjo-files-portal HOST=127.0.0.1 PORT=8090 \
  node server.js
```

سپس `http://localhost:3000/login` را باز کن؛ برای دیدن پنل فایل محلی `http://127.0.0.1:8090` است.

## ۸. رفع اشکال

- **«Railpack could not determine how to build the app» یا «Script start.sh not found»:** یعنی سرویس از ریشهٔ ریپو بیلد شده و Root Directory تنظیم نشده. Settings → Source → Root Directory را روی `/backend`، `/frontend` یا `/portal` بگذار؛ وجود `railway.json` در همان پوشه بیلدر Dockerfile را اجباری می‌کند.
- **Build succeeded ولی صفحه ۵۰۲ یا خطای اتصال به API:** مقدار `INTERNAL_API_URL` را چک کن؛ باید `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:8000` باشد و سرویس `api` هم روی همان پورت گوش بدهد. بعد از اصلاح متغیر، سرویس `web` را دوباره دیپلوی کن تا بیلد با آدرس جدید انجام شود.
- **همهٔ `/api/*` خطای `400 Bad Request` می‌دهند (و پازل امنیتی صفحهٔ ورود خطا می‌گیرد):** یعنی Host داخلی API در `DJANGO_ALLOWED_HOSTS` نیست. مقدار آن باید هر سه را داشته باشد: `darsjo.qqsp.ir,.up.railway.app,.railway.internal`. بعد از ذخیره صبر کن تا سرویس `api` دوباره دیپلوی شود.
- **ورود با خطای CSRF (۴۰۳):** دامنه‌ای که در مرورگر باز کرده‌ای باید در `DJANGO_CSRF_TRUSTED_ORIGINS` باشد (مثلاً `https://darsjo.qqsp.ir` یا `https://*.up.railway.app`).
- **سرویس `files` بالا نمی‌آید:** لاگ استارت باید `[seed_demo] ok` و بعد `[darsjo-portal] listening on 0.0.0.0:8080` را نشان بدهد. اگر `DATABASE_URL` خارجی داده‌ای، آن را بردار تا Postgres داخلی کانتینر بالا بیاید؛ در صورت خطای Postgres داخلی، محتوای `/tmp/darsjo-pg.log` در لاگ چاپ می‌شود.
