# Nasim Movie Bot

ربات تلگرام فارسی برای انتشار فیلم و سریال روی Cloudflare Workers.

## قابلیت‌ها

- نقش‌ها: مالک، ادمین، ناشر، کاربر عادی
- پنل فارسی با دکمه‌های تلگرامی
- انتشار فیلم، سریال و قسمت سریال
- آرشیو اجباری فایل‌ها داخل کانال دیتابیس
- ذخیره اطلاعات، نقش‌ها، کاربران، سشن‌ها و لینک فایل‌ها در Cloudflare KV
- دکمه دانلود زیر پست‌های کانال اصلی
- هدایت کاربر به پیام خصوصی ربات با deep link
- بررسی عضویت کاربر در کانال اصلی قبل از ارسال فایل
- تشخیص خودکار حجم فایل
- تشخیص خودکار کیفیت از `video.height` یا نام فایل
- تشخیص خودکار مدت زمان برای فایل‌های Telegram Video
- fallback دستی برای انتخاب کیفیت
- پیام همگانی برای کاربران ثبت‌شده
- قالب قابل تنظیم برای متن پست

## راه‌اندازی Cloudflare

در Cloudflare یک KV بسازید و id آن را در `wrangler.toml` قرار دهید:

```toml
[[kv_namespaces]]
binding = "BOT_KV"
id = "..."
```

متغیرهای اصلی در `wrangler.toml`:

```toml
[vars]
OWNER_ID = "5327165864"
MAIN_CHANNEL_ID = "-1004223334690"
DB_CHANNEL_ID = "-1004208092671"
MAIN_CHANNEL_URL = "https://t.me/nasim_ar_movie"
BOT_USERNAME = "NasimMovie_Bot"
```

توکن ربات را داخل GitHub نگذارید. در Cloudflare به‌صورت Secret ثبت کنید:

```bash
wrangler secret put BOT_TOKEN
```

## دستورات ربات

- `/start`
- `/upload`
- `/movie`
- `/series`
- `/episode`
- `/cancel`
- `/broadcast`
- `/template`
- `/addpublisher USER_ID`
- `/removepublisher USER_ID`
- `/addadmin USER_ID`
- `/removeadmin USER_ID`

## قالب پست

با دستور `/template` می‌توانید قالب پست را تغییر دهید.

توکن‌های قابل استفاده:

- `{title}`
- `{english_title}`
- `{title_line}`
- `{type}`
- `{type_label}`
- `{year}`
- `{audio}`
- `{genres}`
- `{description}`
- `{imdb}`
- `{duration}`
- `{season}`
- `{episode}`

## نکته مهم

ربات باید در هر دو کانال ادمین باشد:

- کانال اصلی: برای انتشار پست و بررسی عضویت
- کانال دیتابیس: برای ذخیره فایل‌ها و ارسال دوباره آن‌ها

اگر فایل از کانال دیتابیس حذف شود، لینک دانلود همان فایل ممکن است از کار بیفتد.
