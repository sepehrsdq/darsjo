# استقرار نسخهٔ نمایشی روی Railway

نسخهٔ نمایشی فقط ظاهر سامانه را نشان می‌دهد: بدون BigBlueButton، با دادهٔ ساختگی و بدون اتصال به سرور مدرسه. برای اینکه با محدودیت تعداد سرویس‌های Railway (۳ سرویس در پلن Hobby/Trial) مشکلی نباشد، کل دمو فقط **دو سرویس** دارد:

| سرویس | Root Directory | نقش | دامنه |
|---|---|---|---|
| `api` | `backend` | Django/DRF، دیتابیس SQLite داخل کانتینر | فقط خصوصی (`*.railway.internal`) |
| `web` | خالی (ریشهٔ ریپو) | Next.js + سامانهٔ فایل واقعی (`portal`) + PostgreSQL موقت + پروکسی، همه در یک کانتینر | `darsjo.qqsp.ir` و `files.darsjo.qqsp.ir` |

هر دو سرویس را به همین ریپو (شاخهٔ `main`) وصل کن. **حتماً Root Directory هر سرویس را تنظیم کن**؛ اگر خالی بماند Railway از ریشهٔ ریپو با Railpack بیلد می‌گیرد و با خطای «Railpack could not determine how to build the app» شکست می‌خورد. فایل‌های `railway.json` بیلدر Dockerfile را اجباری می‌کنند.

> کانتینر `web` در حالت دمو (`DEMO_MODE=1`) داخل خودش این‌ها را اجرا می‌کند: Next.js روی `127.0.0.1:3001`، سامانهٔ فایل واقعی (`portal`) روی `127.0.0.1:8090`، یک PostgreSQL موقت در `/data/pgdata`، و `deploy/web-demo-proxy.js` روی پورت عمومی `$PORT` که بر اساس هدر `x-darsjo-files` درخواست را به پنل فایل یا Next می‌فرستد. برای همین به سرویس سوم یا سرویس Database نیازی نیست.

## ۱. سرویس `api` (بک‌اند LMS)

سرویس اول را از همین ریپو با Root Directory `backend` بساز (اسم: `api`) و این متغیرها را بگذار:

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

## ۲. سرویس `web` (فرانت‌اند + سامانهٔ فایل)

سرویس `web` را از همین ریپو بساز. **Root Directory را خالی بگذار (یعنی ریشهٔ ریپو)** چون `Dockerfile.web` در ریشه است و هم به `frontend/` و هم به `portal/` نیاز دارد. اگر قبلاً Root Directory آن `frontend` بود، پاکش کن و ذخیره کن تا دوباره از `Dockerfile.web` بیلد شود. (`frontend/Dockerfile` و `portal/Dockerfile` دست‌نخورده می‌مانند برای بیلد جداگانه/تولید.)

| متغیر | مقدار |
|---|---|
| `DEMO_MODE` | `1` |
| `INTERNAL_API_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:8000` |
| `PORT` | `3000` |
| `HOSTNAME` | `0.0.0.0` (لازم نیست؛ در حالت دمو داخل اسکریپت ست می‌شود، گذاشتنش ضرری ندارد) |

- پورت داخلی `api` همان `PORT=8000` سرویس `api` است؛ اگر عوضش کردی، `INTERNAL_API_URL` را هم با همان پورت بگذار. اسم سرویس `api` در داشبورد اگر چیز دیگری است (مثلاً `darsjo`)، همان اسم را در `${{...}}` بگذار.
- `INTERNAL_API_URL` هنگام **بیلد** هم لازم است، چون مقصد rewrite مسیر `/api/*` در بیلد Next ثبت می‌شود؛ `Dockerfile.web` این متغیر را به‌صورت `ARG` می‌گیرد و Railway متغیرهای سرویس را به بیلد پاس می‌دهد. بعد از عوض‌کردن این متغیر باید دوباره دیپلوی کنی.
- Healthcheck در `railway.json` ریشه روی `/login` تنظیم شده است.
- در Settings → Networking یک دامنهٔ عمومی بگیر (موقتاً `*.up.railway.app`) تا ورکرهای Cloudflare به آن اشاره کنند.
- بیلد اول چند دقیقه طول می‌کشد (Next.js build + نصب PostgreSQL و وابستگی‌های `portal`). در لاگ استارت باید ببینی: `[seed_demo] ok: 5 accounts ...`، بعد `[darsjo-portal] listening on 127.0.0.1:8090`، بعد `[web-demo] listening on 0.0.0.0:3000` (یا پورت تنظیم‌شده).
- اگر `DEMO_MODE=1` نباشد، همین ایمیج رفتار قبلی را دارد و فقط Next.js را اجرا می‌کند (بدون پنل فایل و پروکسی).

### سامانهٔ فایل داخل همین کانتینر

- کد واقعی Node.js (`portal/`) با همان UI و امکانات اصلی (پوشه‌ها، جستجو، آپلود، رسانه‌ها، جلسات و ضبط‌ها، کاربران، نمای کلی) اجرا می‌شود، ولی روی PostgreSQL موقت داخل `/data/pgdata` و با دادهٔ ساختگی.
- در حالت دمو اگر `DATABASE_URL` (یا `PGHOST`) نداده باشی، `deploy/web-entrypoint.sh` اول Postgres موقت را بالا می‌آورد، بعد `portal/seed_demo.js` جدول‌ها را ریست و حساب‌های `admin` (`Admin@1405pass`) و `teacher1..4` (`Teacher@1405`) را با همان رمزهای LMS می‌سازد، برای هر معلم فایل‌های نمونه (PDF/PNG/TXT) در پوشه‌ها می‌نویسد و چند جلسهٔ ضبط‌شدهٔ نمونه در تب «جلسات و ضبط‌ها» می‌گذارد. سپس پنل و Next بالا می‌آیند.
- دیتابیس هر دیپلوی با فایل‌سیستم تازه از نو ساخته می‌شود؛ پس به سرویس Database در Railway نیازی نیست.
- با `DEMO_MODE=1` کد امنیتی ورود لازم نیست، صفحهٔ ورود دکمه‌های «ورود سریع» مدیر و معلم را نشان می‌دهد و پشتیبان‌گیری غیرفعال است. آپلود فایل واقعاً کار می‌کند ولی فایل‌ها روی فایل‌سیستم موقت کانتینر هستند و تا دیپلوی بعدی می‌مانند (سقف ۲۵ مگابایت).
- اگر کسی `files.darsjo.qqsp.ir` را باز کند، ورکر Cloudflare هدر `x-darsjo-files: 1` را اضافه می‌کند و پروکسی درخواست را به پنل فایل می‌فرستد؛ بقیهٔ درخواست‌ها به Next می‌روند.

## ۳. دامنه‌ها (Cloudflare)

ورکر `darsjo` برای دامنهٔ اصلی دست‌نخورده می‌ماند (به دامنهٔ Railway سرویس `web` اشاره می‌کند):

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

یک ورکر **جدید** (مثلاً `files-darsjo`) بساز که به همان دامنهٔ Railway سرویس `web` اشاره کند ولی هدر `x-darsjo-files: 1` را اضافه کند:

```js
// ورکر files-darsjo — برای files.darsjo.qqsp.ir
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.hostname = "<دامنهٔ-railway-سرویس-web>.up.railway.app";
    const proxied = new Request(url, request);
    proxied.headers.set("x-darsjo-files", "1");
    return fetch(proxied);
  }
}
```

برای این ورکر جدید در Cloudflare: **Settings → Domains & Routes → Add → Custom Domain** و ثبت دامنهٔ `files.darsjo.qqsp.ir`. رکورد DNS و SSL خودکار ساخته می‌شود. (هر دو دامنه به یک سرویس Railway اشاره می‌کنند؛ فقط این هدر تعیین می‌کند درخواست به پنل فایل برود یا به LMS.)

> اگر بعداً سرویس `files` جداگانه ساختی (پلن اجازه داد)، `portal/Dockerfile` و `portal/railway.json` آماده‌اند؛ فقط ورکر `files-darsjo` را به دامنهٔ آن سرویس عوض کن (هدر `x-darsjo-files` دیگر لازم نیست).

## ۴. هزینه و خواب

- روی هر دو سرویس `web` و `api` گزینهٔ Serverless (Settings → Deploy) را روشن کن تا بعد از بی‌کاری بخوابند.
- سقف رم هر سرویس را محدود کن (مثلاً ۵۰۰MB برای `web` چون Postgres و Next و پنل با هم هستند) و در اکانت یک Usage Limit بگذار.
- فقط دو سرویس داری و سرویس Database جداگانه‌ای در قبض نیست.

## ۵. در حالت نمایشی چه چیزی شبیه‌سازی یا ساده‌سازی می‌شود

### LMS (`api` + `web`)

- «شروع کلاس» و ورود دانش‌آموز/مهمان به‌جای BigBlueButton به `/demo/classroom` می‌رود؛ یک صفحهٔ نمونه از اتاق کلاس داخل فرانت‌اند.
- وضعیت «در حال برگزاری» از جلسه‌های محلی خوانده می‌شود و همگام‌سازی ضبط‌ها با BBB انجام نمی‌شود.
- ضبط‌های نمونه به همان `/demo/classroom?mode=replay` اشاره می‌کنند و لینک دانلود ندارند.
- `seed_demo --force --demo` برای هر درس دو جلسهٔ پایان‌یافته و یک ضبط نمونه، برای هر معلم سه فایل نمونه و چند ورود مهمان می‌سازد.
- صفحهٔ ورود پازل امنیتی نمی‌خواهد و دکمهٔ ورود سریع با حساب‌های نمونه (`admin / Admin@1405pass` و `teacher1 / Teacher@1405`) را نشان می‌دهد.
- نوار پایین صفحه لینک «اتاق کلاس نمونه» و «سامانهٔ فایل» را دارد.

### سامانهٔ فایل (`portal` داخل `web`)

- کد واقعی پنل با Postgres موقت و دادهٔ ساختگی در همان کانتینر `web` اجرا می‌شود.
- اگر `FILES_PUBLIC_URL` سرویس `api` تنظیم نشده باشد، فرانت‌اند به‌جای پنل واقعی صفحهٔ شبیه‌سازی‌شدهٔ `/demo/files` را نشان می‌دهد.
- FTP و پشتیبان‌گیری در دمو نیستند (دکمهٔ پشتیبان‌گیری پیام «در نسخهٔ نمایشی فعال نیست» می‌دهد).

## ۶. اجرای محلی نسخهٔ نمایشی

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

## ۷. رفع اشکال

- **«Railpack could not determine how to build the app» یا «Script start.sh not found»:** یعنی Root Directory درست نیست. `api` باید `backend` باشد و `web` باید خالی (ریشهٔ ریپو) باشد؛ فایل‌های `railway.json` بیلدر Dockerfile را اجباری می‌کنند.
- **Build succeeded ولی صفحه ۵۰۲ یا خطای اتصال به API:** مقدار `INTERNAL_API_URL` را چک کن؛ باید `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:8000` باشد و سرویس `api` هم روی همان پورت گوش بدهد. بعد از اصلاح متغیر، سرویس `web` را دوباره دیپلوی کن تا بیلد با آدرس جدید انجام شود.
- **همهٔ `/api/*` خطای `400 Bad Request` می‌دهند (و پازل امنیتی صفحهٔ ورود خطا می‌گیرد):** یعنی Host داخلی API در `DJANGO_ALLOWED_HOSTS` نیست. مقدار آن باید هر سه را داشته باشد: `darsjo.qqsp.ir,.up.railway.app,.railway.internal`. بعد از ذخیره صبر کن تا سرویس `api` دوباره دیپلوی شود.
- **ورود با خطای CSRF (۴۰۳):** دامنه‌ای که در مرورگر باز کرده‌ای باید در `DJANGO_CSRF_TRUSTED_ORIGINS` باشد (مثلاً `https://darsjo.qqsp.ir` یا `https://*.up.railway.app`).
- **`files.darsjo.qqsp.ir` صفحهٔ LMS را نشان می‌دهد یا ۴۰۴ می‌دهد:** ورکر `files-darsjo` باید هدر `x-darsjo-files: 1` را اضافه کند و به دامنهٔ Railway سرویس `web` اشاره کند؛ و در سرویس `web` باید `DEMO_MODE=1` باشد.
- **سرویس `web` بالا نمی‌آید:** لاگ استارت را ببین؛ اگر Postgres موقت خطا داد محتوای `/tmp/darsjo-pg.log` در همان لاگ چاپ می‌شود. اگر `DATABASE_URL` خارجی داده‌ای، برش دار تا Postgres داخلی کانتینر بالا بیاید. برای دیدن خطای بیلد/اجرا، تب Deployments → View logs → Build/Deploy logs.
- **با `files.darsjo.qqsp.ir` صفحهٔ ورود پنل می‌آید ولی ورود کار نمی‌کند:** مطمئن شو در مرورگر همان دامنهٔ `https://files.darsjo.qqsp.ir` باز است (نه دامنهٔ Railway) و کوکی‌ها مسدود نیستند.
