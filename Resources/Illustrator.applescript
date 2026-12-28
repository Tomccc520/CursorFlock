-- @copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
-- @author UIED技术团队 @createDate 2026-12-28
-- 只执行安装包内的 Illustrator 只读脚本，不调用 activate。
on run argv
  set scriptFile to POSIX file (item 1 of argv) as alias
  set jsCode to read scriptFile as «class utf8»
  set sessionKey to item 3 of argv
  if application id "com.adobe.illustrator" is not running then return "wait"
  tell application id "com.adobe.illustrator"
    with timeout of 10 seconds
      return do javascript jsCode with arguments {sessionKey}
    end timeout
  end tell
end run
