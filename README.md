# KamelRec - مستندات التطبيق

## نظرة عامة
KamelRec - recorder الشاشة الحديث والعصري-first لنظام Windows. recorder خفيف الوزن مع UI هادئ، دعم RTL/Arabic، وميزاتRecording كاملة.

## الميزات
- **Recording**:
  - Full screen, specific screen, window, region
  - System audio + microphone
  - Pause/Resume
  - Timer
  - Output folder selection
  - Recent list with open/reveal/rename/delete

- **Quality Settings**:
  - Resolution presets: native, 1080p, 720p, 480p
  - FPS presets: 15, 24, 30, 60
  - Quality: high, medium, low
  - Format: auto (WebM-first), mp4 (if supported)
  - Target bitrate computation

- **UI**:
  - Arabic default + English
  - RTL layout support
  - Dark + Light + System themes
  - Custom CSS (لا Tailwind)
  - frameless custom window
  - Keyboard accessible

- **State Machine**:
  - idle → preparing → recording ↔ paused → finalizing → completed
  - Error handling with persistence
  - Resource cleanup
  - No UI freezing

- **Keyboard Shortcuts** (local only):
  - `Ctrl+Alt+R`: Start/stop recording
  - `Ctrl+Alt+P`: Pause/Resume
  - `Ctrl+Alt+S`: Screenshot

- **Text Overlay** (Text over video):
  - Multiple independent text layers
  - Text burned into final video files
  - Live editing during recording
  - Mini toolbar quick-access with inline editor

- **Text Overlay Features**:
  - Multiple independent text layers with own color, size, position, opacity, visibility
  - Text: personal name, YouTube channel, title, copyright, phrase, multi-line paragraph; Arabic/French/English
  - RTL auto-detected and applied both in preview and canvas
  - Controls: text color picker + presets, font-size slider/list, font family, bold, italic, alignment, line spacing
  - Drag-and-drop text anywhere in video preview using normalized coordinates relative to video frame
  - Optional background color/opacity/padding, outline, text shadow
  - Text must be embedded in recorded video, not preview-only
  - Live changes during recording: text, color, size, position, show/hide without stopping audio/video
  - Persist overlay settings and reusable templates across restarts
  - Quick-add presets: personal name, channel, title, copyright, quote, paragraph
  - Hidden overlays remain visible as ghost outlines in preview, excluded from canvas layer

## الأوامر
```bash
npm install
npm run dev      # تطوير
npm run build    # بناء الإنتاج
npm run typecheck # Typecheck
npm run test     # اختبارات
npm run selftest # Build + test recording
npm run icons:generate # Generate icons
npm run dist:dir # Package in directory mode
```

## القيود
- لا يتطلب Rust/cargo, FFmpeg, or dotnet SDK
- WebM (VP9/Opus) primary; MP4 only if `MediaRecorder.isTypeSupported`
- Region recording performance depends on display capture
- No global hotkeys - shortcuts work only within window
- Text burned at recording time only; cannot edit finished recordings
- Recording always goes through Canvas pipeline, adding slight overhead especially at 4K/60fps
- Slight differences in text rendering between preview and final video
- Available fonts are system-installed on Windows; no embedded fonts
- Screenshots do not contain text; feature is for video recording only
- Maximum 20 overlays and 30 templates; max text length 4000 characters
- No per-layer animations, delays, or gradient colors
- MP4 available only if MediaRecorder supports it, otherwise falls back to WebM

## النصوص فوق الفيديو (Text Overlay)

يمكن إضافة نصوص متعددة فوق الشاشة أثناء التسجيل، وتُحرق هذه النصوص فعليًا داخل ملف الفيديو الناتج (وليست معاينة فقط). افتح تبويب **«النصوص»** في اللوحة الجانبية.

### الاستخدام
1. اضغط **«إضافة نص»** لإنشاء طبقة، أو اختر أحد الإضافات السريعة: اسم شخصي، قناة يوتيوب، عنوان فيديو، حقوق النشر، عبارة قصيرة، فقرة.
2. اكتب النص في حقل النص. يدعم الأسطر المتعددة والعربية والفرنسية والإنجليزية، ويُكتشف اتجاه الكتابة (RTL/LTR) تلقائيًا.
3. اضبط الخط وحجمه، العريض/المائل، المحاذاة، تباعد الأسطر، اللون، الشفافية، الخلفية، الحدود، والظل.
4. اسحب النص داخل المعاينة لوضعه في أي مكان. الموضع محفوظ نسبةً إلى إطار الفيديو، لذلك تغيير حجم النافذة لا يحرّك النص في التسجيل.
5. استخدم أزرار المواضع الجاهزة أو **«إعادة إلى المنتصف»** لإعادة الضبط.
6. يمكن إخفاء أي طبقة من زر العين؛ تبقى محفوظة وتظهر باهتة في المعاينة للتعديل، لكنها لا تُحرق في الفيديو.
7. كل التغييرات تُطبّق مباشرة أثناء التسجيل دون إيقاف الصوت أو الفيديو.
8. لحفظ تنسيق وإعادة استخدامه: اكتب اسم القالب ثم **«حفظ»»، ويمكن تطبيقه على الطبقة المحددة أو إنشاء طبقة جديدة به.

تُحفظ الطبقات والقوالب في إعدادات التطبيق وتُستعاد بعد إعادة التشغيل.

#### شريط الأدوات العائم (Mini Toolbar) - إضافة الاسم السريع

يمكنك إضافة طبقة نصية بسرعة بدون فتح النافذة الرئيسية، عبر الشريط العائم الصغير:

1. أثناء التسجيل، اضغط على أيقونة **الشخص 👤** (Add name) في الشريط العائم
2. ستظهر لوحة تعديل صغيرةinline أسفل الأزرار تحتوي على:
   - حقل كتابة النص
   - شريط تحكم حجم الخط (8px إلى 300px)
   - أزرار تحريك النص (يمين، يسار، أعلى، أسفل)
   - زر إظهار/إخفاء العين
   - زر حذف الطبقة
   - أزرار **تطبيق** و**إلغاء** في الأسفل
3. اضغط **تطبيق** لحفظ التغييرات وحرق النص في الفيديو
4. اضغط **إلغاء** للعودة للقيم الأصلية دون الحفظ
5. تتسع نافذة الشريط العائم تلقائيًا لاستيعاب اللوحة، أو يمكنك سحب الحافة السفلية لتغيير الحجم يدويًا

| الوضع | الارتفاع |
|-------|---------|
| **عادي** (قبل فتح المحرر) | 72px |
| **بعد فتح المحرر** (زر إضافة الاسم) | 312px تلقائياً |
| **يدوي** (سحب الحافة السفلية) | غير محدود |

لتغيير الحجم يدوياً:
- ضع الماوس على **حافة الشريط السفلية**
- عندما يتحول المؤشر إلى سهم رأسي `↕`، اضغط واسحب لتكبير أو تصغير الشريط

<sup>ملاحظة: يتغير ارتفاع الشريط من 72px إلى 312px عند فتح لوحة التعديل، ويمكن للسحب اليدوي زيادته أو تقليله حسب الحاجة.</sup>

### الملفات المضافة أو المعدّلة
- `src/shared/overlay.ts` (جديد): نموذج النص، الحدود، القيم الافتراضية، كشف RTL، وحساب موضع الصندوق.
- `src/renderer/src/lib/text-overlay.ts` (جديد): مخزن الطبقات ومركّب النص على Canvas مع تخزين مؤقت.
- `src/renderer/src/components/OverlayPreview.tsx` (جديد): معاينة مباشرة قابلة للسحب.
- `src/renderer/src/components/TextOverlayPanel.tsx` (جديد): واجهة التحرير والقوالب.
- `tests/overlay.test.ts` (جديد): اختبارات التطبيع، RTL، المواضع، والحفظ.
- `src/renderer/src/components/OverlayMiniEditor.tsx` (جديد): لوحة التعديل الصغرى مع أزرار تطبيق وإلغاء.
- `src/renderer/src/components/MiniToolbar.tsx` (محدث): تضمين لوحة التعديل inline وزر إضافة الاسم.
- `src/renderer/src/styles.css` (محدث): تغيير تنسيق `.mini-editor` وجعله جزءاً من تدفق النافذة.
- `src/main/index.ts` (محدث): تمكين تغيير حجم نافذة الشريط العائم.
- `src/renderer/src/App.tsx` و`Stage.tsx`: إدارة الحالة، التبويب، والحفظ التلقائي.
- `src/shared/types.ts` و`settings.ts`: حقول `overlays` و`overlayTemplates` والتحقق منها.
- `src/renderer/src/i18n.tsx` و`styles.css` و`Icons.tsx`: النصوص والتصميم والأيقونات.

### قائمة التحقق (18 حالة)
1. إضافة طبقة نص واحدة وظهورها في المعاينة والفيديو.
2. إضافة عدة طبقات مستقلة وتعديل كل واحدة دون تأثير على الأخريات.
3. نص عربي: اتجاه RTL ومحاذاة صحيحة.
4. نص فرنسي/إنجليزي: اتجاه LTR ومحاذاة صحيحة.
5. نص متعدد الأسطر/فقرة طويلة: التفاف تلقائي داخل الإطار.
6. تغيير لون النص والألوان الجاهزة.
7. تغيير حجم الخط بالمنزلق والقيم الجاهزة.
8. تغيير الخط والعريض/المائل والمحاذاة وتباعد الأسطر.
9. سحب النص إلى مواضع مختلفة بدقة.
10. أزرار المواضع الجاهزة وإعادة الضبط.
11. خلفية النص: تشغيل/إيقاف، اللون، الشفافية، والمسافة.
12. حدود النص: اللون والسماكة.
13. ظل النص: اللون والشفافية والتمويه والإزاحة.
14. شفافية النص وإخفاء/إظهار الطبقة.
15. تعديل النص واللون والحجم والموضع والإخفاء أثناء التسجيل ثم التأكد من الفيديو الناتج.
16. إعادة تشغيل التطبيق والتأكد من بقاء الطبقات والقوالب.
17. **شريط الأدوات العائم**: ظهور لوحة التحرير مع أزرار Apply/Cancel عند الضغط على زر "إضافة الاسم" 👤
18. **تغيير الحجم**: إمكانية سحب الحافة السفلية للشريط العائم لتغيير ارتفاعه

### القيود الحالية
- النص يُحرق وقت التسجيل فقط؛ لا يمكن تعديل تسجيل منتهٍ afterward.
- التسجيل يمر دائماً عبر Canvas لتمكين التعديل المباشر، ما يضيف حملًا بسيطًا على المعالج خاصة بدقة 4K و60 إطارًا.
- قد يختلف موضع/شكل الحروف بمقدار بسيط جدًا بين معاينة المتصفح والفيديو debido إلى اختلاف محرك رسم النص.
- الخطوط المتاحة هي خطوط النظام المثبتة على Windows؛ لا تُضمّن خطوط داخل التطبيق.
- الصور الملتقطة (Screenshot) لا تحتوي النصوص؛ الميزة مخصصة لتسجيل الفيديو.
- الحد الأقصى 20 طبقة و30 قالبًا، وطول النص 4000 حرف.
- لا توجد حركات أو توقيتات ظهور لكل طبقة، ولا تدوير أو تدرجات لونية.
- MP4 متاح فقط إذا كان MediaRecorder يدعمه، وإلا يعود التطبيق إلى WebM.

### Arabic Support
- اللغة الافتراضية: العربية (ar)
- اتجاه التخطيط: RTL
- واجهة: مظلمة/مضيئة/نظام
- أزرار ورسائل بالعربية