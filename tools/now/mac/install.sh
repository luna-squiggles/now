#!/bin/zsh
# Run this yourself, once: builds NowSync, puts it in ~/Applications and runs it every ten minutes.
# To remove it: tools/now/mac/install.sh --remove
set -e
here=${0:A:h}; app=~/Applications/NowSync.app; agent=~/Library/LaunchAgents/now-page.sync.plist
launchctl bootout gui/$UID/now-page.sync 2>/dev/null || true
if [[ $1 == --remove ]]; then rm -rf $app $agent; echo "Removed."; exit; fi
$here/build.sh
mkdir -p ~/Applications ~/Library/LaunchAgents ~/Library/Logs
rm -rf $app; cp -R $here/build/NowSync.app $app
cat > $agent <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>now-page.sync</string>
<key>ProgramArguments</key><array><string>$app/Contents/MacOS/NowSync</string></array>
<key>StartInterval</key><integer>600</integer>
<key>RunAtLoad</key><true/>
<key>StandardOutPath</key><string>$HOME/Library/Logs/NowSync.log</string>
<key>StandardErrorPath</key><string>$HOME/Library/Logs/NowSync.log</string>
</dict></plist>
P
launchctl bootstrap gui/$UID $agent
echo "Installed. Log: ~/Library/Logs/NowSync.log"
