#!/bin/bash
# Testi çalıştırır, uygulama silinmeden ekran görüntülerini alır.
set -e
gradle :app:assembleDebug :app:assembleDebugAndroidTest --no-daemon
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w com.sahin.ayrac.test/androidx.test.runner.AndroidJUnitRunner | tee sonuc.txt
mkdir -p ekran
adb pull /sdcard/Android/data/com.sahin.ayrac/files/. ekran/ || true
adb logcat -d | grep -iE "chromium|ayrac" | tail -80 > ekran/gunluk.txt || true
adb logcat -d | grep -E 'AyracOlcu|CONSOLE' || true
grep -q "OK (" sonuc.txt
