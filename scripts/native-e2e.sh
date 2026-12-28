#!/usr/bin/env bash
set -euo pipefail

# Build the harness app (harness/) for a phone, install it on the running
# Android emulator or iPhone simulator, and run maestro/ against it.
#
#   scripts/native-e2e.sh android      # an emulator already booted (adb)
#   scripts/native-e2e.sh ios          # macOS: boots the newest iPhone simulator
#
# A release build, so the JavaScript is inside the app and no Metro runs.
# Screens, Maestro's report and logs go to shots/native/<platform>/. Needs
# Maestro on PATH (scripts/install-maestro.sh) and JDK 17 or later.

usage="usage: scripts/native-e2e.sh android|ios"
[ "$#" -eq 1 ] || { echo "$usage" >&2; exit 2; }
platform=$1
case "$platform" in android | ios) ;; *) echo "$usage" >&2; exit 2 ;; esac
command -v maestro >/dev/null || { echo "native-e2e: maestro is not on PATH (scripts/install-maestro.sh)" >&2; exit 2; }

root=$(cd "$(dirname "$0")/.." && pwd)
app_id=org.sabeelinstitute.appkit.harness
out="$root/shots/native/$platform"
rm -rf "$out"
mkdir -p "$out"

cd "$root/harness"
if [ "$platform" = android ]; then
  command -v adb >/dev/null || { echo "native-e2e: adb is not on PATH" >&2; exit 2; }
  # An emulator, never a real phone or tablet, which adb finds over Wi-Fi with
  # nothing plugged in. adb reads ANDROID_SERIAL; Maestro is told by --device.
  serial=$(adb devices | sed -n 's/^\(emulator-[0-9]*\)\tdevice$/\1/p')
  [ "$(printf '%s\n' "$serial" | grep -c .)" -eq 1 ] \
    || { echo "native-e2e: needs exactly one Android emulator; found: ${serial:-none}" >&2; exit 1; }
  export ANDROID_SERIAL=$serial
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] \
    || { echo "native-e2e: no booted Android emulator (adb)" >&2; exit 1; }
  # Android says "Pixel Launcher isn't responding" over whatever app comes
  # after, and Maestro sees only that. The option stops new ones and leaves one
  # already up, which a slow emulator raises while it boots, so that is closed.
  # The harness app crashing still fails the flow: what it waits for never shows.
  adb shell settings put global hide_error_dialogs 1
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null
  CI=1 npx --no-install expo prebuild --platform android --no-install >/dev/null
  (cd android && ./gradlew assembleRelease -PreactNativeArchitectures=x86_64 --quiet)
  apk=android/app/build/outputs/apk/release/app-release.apk
  [ -f "$apk" ] || { echo "native-e2e: the build made no $apk" >&2; exit 1; }
  adb install -r "$apk" >/dev/null
  device=(--device "$serial")
else
  [ "$(uname)" = Darwin ] || { echo "native-e2e: ios needs macOS and Xcode" >&2; exit 2; }
  udid=$(xcrun simctl list devices available -j | node -e '
    const { devices } = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const phones = Object.entries(devices)
      .filter(([runtime]) => /SimRuntime\.iOS-/.test(runtime))
      .flatMap(([runtime, list]) => list.map((d) => ({ ...d, runtime })))
      .filter((d) => /^iPhone/.test(d.name));
    const pick = phones.find((d) => d.state === "Booted") ??
      phones.sort((a, b) => b.runtime.localeCompare(a.runtime, undefined, { numeric: true }))[0];
    if (!pick) { console.error("no iPhone simulator is available"); process.exit(1); }
    console.log(pick.udid);')
  xcrun simctl boot "$udid" 2>/dev/null || true
  CI=1 npx --no-install expo prebuild --platform ios >/dev/null
  workspace=$(find ios -maxdepth 1 -name '*.xcworkspace' | head -1)
  scheme=$(basename "$workspace" .xcworkspace)
  derived=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/harness-ios.XXXXXX")
  xcodebuild -workspace "$workspace" -scheme "$scheme" -configuration Release -sdk iphonesimulator \
    -destination "id=$udid" -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO -quiet build
  app=$(find "$derived/Build/Products/Release-iphonesimulator" -maxdepth 1 -name '*.app' | head -1)
  [ -n "$app" ] || { echo "native-e2e: the build made no .app" >&2; exit 1; }
  xcrun simctl bootstatus "$udid" -b >"$out/simulator-boot.log" 2>&1
  xcrun simctl install "$udid" "$app"
  # Maestro's driver starts on the simulator, slowly on a CI Mac.
  export MAESTRO_DRIVER_STARTUP_TIMEOUT=600000
  device=(--device "$udid")
fi

cd "$root"
status=0
maestro "${device[@]}" test maestro --format junit --output "$out/report.xml" --test-output-dir "$out" || status=$?
if [ "$status" -ne 0 ] && [ "$platform" = ios ]; then
  maestro "${device[@]}" hierarchy >"$out/hierarchy-at-failure.json" 2>/dev/null || true
fi
echo "native-e2e: $app_id on $platform, maestro exit $status; screens in $out"
exit "$status"
