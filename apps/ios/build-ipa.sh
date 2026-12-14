#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
xcodegen generate
xcodebuild -project PersonalMediaPlayer.xcodeproj -scheme PersonalMediaPlayer \
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO build

app="build/Build/Products/Release-iphoneos/PersonalMediaPlayer.app"
test -d "$app/PlugIns/PlaybackWidget.appex"
package_dir="$(mktemp -d)"
trap 'rm -rf "$package_dir"' EXIT
mkdir "$package_dir/Payload"
ditto "$app" "$package_dir/Payload/PersonalMediaPlayer.app"
ditto -c -k --keepParent "$package_dir/Payload" "$PWD/build/PersonalMediaPlayer.ipa"
