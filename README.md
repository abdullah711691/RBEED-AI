# RBEED AI

مشروع RBEED AI بواجهة V7 وخادم وسيط آمن لنماذج Gemini.

## حالة المستودع الحالية
- ملفات الخادم والحماية وإعدادات النشر موجودة.
- ملف الواجهة الأصلي `site/index.html` لم يُرفع بعد؛ لذلك لم يتم نشر التطبيق للمستخدمين بعد.
- ملف `site/firebase-config.js` قالب يحتاج بيانات تطبيق Firebase Web العامة.

## المكونات
- `site/`: ملفات الواجهة.
- `backend/`: خادم Node.js يتحقق من Firebase ID Token ويحمي مفتاح Gemini.
- `render.yaml`: إعداد خدمة Render.
- `firestore.rules`: عزل بيانات كل مستخدم.
- `.github/workflows/pages.yml`: إعداد نشر الواجهة بعد اكتمالها.

## الأسرار المطلوبة على Render
- `GEMINI_API_KEY`: مفتاح Google AI Studio.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: JSON حساب خدمة Firebase Admin.
- `ALLOWED_ORIGINS`: أصل الواجهة المنشورة فقط.
- `RATE_LIMIT_PER_MINUTE`: حد الطلبات بالدقيقة (الافتراضي 20).

لا تضع أي مفتاح أو ملف حساب خدمة في GitHub أو في ملفات الواجهة.

## إعداد Firebase
1. أنشئ مشروع Firebase وتطبيق Web.
2. فعّل Email/Password وAnonymous، وGoogle إذا رغبت.
3. ضع إعدادات Web العامة في `site/firebase-config.js`.
4. فعّل Firestore وانشر قواعد `firestore.rules`.
5. أنشئ Service Account واحفظ JSON في أسرار Render فقط.

## النشر
- Render: Root Directory = `backend`، Build = `npm install`، Start = `npm start`.
- GitHub Pages: اختر GitHub Actions كمصدر Pages بعد إضافة `site/index.html`.
- بعد نشر الخادم، ضع رابط Render في إعدادات التطبيق داخل حقل Backend Proxy URL.

لا تعتبر الخدمة جاهزة قبل اختبار تسجيل الدخول والدردشة والبث وتوليد الصور والصوت end-to-end.
