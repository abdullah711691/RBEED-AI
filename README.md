# RBEED AI

مشروع RBEED AI بواجهة V7 وخادم وسيط آمن لنماذج Gemini.

## مكونات المستودع
- `site/index.html`: واجهة التطبيق الأصلية (يجب إضافتها قبل تفعيل GitHub Pages).
- `site/firebase-config.js`: إعدادات Firebase Web العامة فقط.
- `backend/`: خادم Node.js يتحقق من Firebase ID Token ويحمي مفتاح Gemini.
- `render.yaml`: إعداد خدمة Render.
- `.github/workflows/pages.yml`: نشر الواجهة عبر GitHub Pages.

## أسرار الخادم
أضف القيم التالية في لوحة استضافة Render كمتغيرات سرية:
- `GEMINI_API_KEY`: مفتاح Google AI Studio.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: محتوى JSON لحساب خدمة Firebase Admin.
- `ALLOWED_ORIGINS`: أصل الموقع المنشور فقط، مثل `https://abdullah711691.github.io`.

لا تضع هذه القيم في GitHub أو داخل ملفات الواجهة.

## إعداد Firebase
1. أنشئ مشروع Firebase وتطبيق Web.
2. فعّل Email/Password وAnonymous، وفعّل Google إذا أردت.
3. ضع إعدادات تطبيق Web العامة في `site/firebase-config.js`.
4. فعّل Firestore وانشر قواعد `firestore.rules`.
5. أنشئ Service Account واحفظ JSON في Render فقط.

## النشر
- Render: أنشئ Web Service من هذا المستودع، مع Root Directory = `backend`، Build = `npm install`، Start = `npm start`.
- GitHub Pages: من إعدادات المستودع اختر GitHub Actions كمصدر Pages.
- بعد نشر الخادم، ضع عنوان Render في إعدادات التطبيق داخل حقل Backend Proxy URL.
- لا تعلن الجاهزية قبل اختبار تسجيل الدخول والدردشة والبث وتوليد الصور والصوت فعلياً.

## اختبار الخادم
`GET /health` يعرض حالة إعداد AI والمصادقة دون كشف أسرار.
