#!/bin/bash
# Runs inside the workflow, once the virtual phone has started.
set -e
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
V=$(adb shell dumpsys package com.android.chrome | grep -m1 versionName | sed 's/.*=//' | tr -d '\r'); echo "Chrome $V"
L=$(curl -s "https://googlechromelabs.github.io/chrome-for-testing/LATEST_RELEASE_${V%%.*}")
curl -s "https://storage.googleapis.com/chrome-for-testing-public/$L/linux64/chromedriver-linux64.zip" -o driver.zip && unzip -qjo driver.zip -d driver
./driver/chromedriver --port=9515 > driver.log 2>&1 &
sleep 2
node test/phone.mjs android
