#!/bin/zsh
# Builds NowSync.app in tools/now/mac/build. Installs nothing.
set -e
here=${0:A:h}; app=$here/build/NowSync.app; node=$(command -v node)
year=$($node -p 'JSON.parse(fs.readFileSync(process.argv[1])).firstYear || ""' $here/../../../now/config.json)
rm -rf $app; mkdir -p $app/Contents/MacOS
cat > $app/Contents/Info.plist <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>now-page.sync</string>
<key>CFBundleName</key><string>NowSync</string>
<key>CFBundleExecutable</key><string>NowSync</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSUIElement</key><true/>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSCalendarsFullAccessUsageDescription</key><string>Counts your meetings for your /now page. Only totals leave this Mac.</string>
<key>NowFirstYear</key><string>$year</string>
<key>NowNode</key><string>$node</string>
<key>NowSync</key><string>$here/sync.mjs</string>
</dict></plist>
P
swiftc -O -swift-version 6 -o $app/Contents/MacOS/NowSync $here/NowSync.swift
codesign --force --sign "${NOW_SIGN_AS:--}" $app
echo "Built $app"
