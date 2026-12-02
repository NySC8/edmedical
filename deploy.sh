#!/usr/bin/env bash
# ساخت پوشهٔ dist/ فقط با فایل‌های عمومی (بدون .py و .sql و README و کلیدها) — این پوشه را روی هاست آپلود کنید
set -euo pipefail
cd "$(dirname "$0")"
[ "${LIVE:-0}" = "1" ] && echo "▶ حالت انتشار نهایی (ایندکس باز)" || echo "▶ حالت نمایشی (ایندکس بسته)"
python3 build.py
rm -rf dist && mkdir dist
cp -r ./*.html ./*.css ./*.js ./*.jpg ./*.png ./*.gif ./*.webp ./*.svg ./*.woff2 ./*.xml ./*.txt ./*.webmanifest ./CNAME ./_headers ./.htaccess ./.nojekyll dist/ 2>/dev/null || true
rm -f dist/ava.css dist/style.base.css dist/script.js
echo "✓ dist/ آماده است ($(ls dist | wc -l) فایل)"
