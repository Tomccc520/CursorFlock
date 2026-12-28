-- @copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
-- @author UIED技术团队 @createDate 2026-12-28
-- 只读跟随不激活宿主。仅回放入口在首帧激活 Illustrator，后续由播放器确认前台状态。
on run argv
  set scriptFile to POSIX file (item 1 of argv) as alias
  set jsCode to read scriptFile as «class utf8»
  set sessionKey to item 3 of argv
  if (item 1 of argv) ends with "/IllustratorReplay.jsx" then
    set sourcePath to item 2 of argv
    tell application id "com.adobe.illustrator"
      with timeout of 120 seconds
        if sessionKey is "" then activate
        return do javascript jsCode with arguments {sourcePath, sessionKey}
      end timeout
    end tell
  end if
  if application id "com.adobe.illustrator" is not running then return "wait"
  tell application id "com.adobe.illustrator"
    with timeout of 10 seconds
      return do javascript jsCode with arguments {sessionKey}
    end timeout
  end tell
end run
