-- @copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
-- @author UIED技术团队 @createDate 2026-12-28
-- 仅将内置脚本发送给 Photoshop。文件路径和文档标识均通过独立参数传入。
on run argv
  set scriptFile to POSIX file (item 1 of argv) as alias
  set jsCode to read scriptFile as «class utf8»
  set sourcePath to item 2 of argv
  set sessionKey to item 3 of argv
  set displayMode to "precise"
  if (count of argv) > 3 then set displayMode to item 4 of argv
  tell application id "com.adobe.Photoshop"
    with timeout of 180 seconds
      if sessionKey is "" then activate
      return do javascript jsCode with arguments {sourcePath, sessionKey, displayMode}
    end timeout
  end tell
end run
