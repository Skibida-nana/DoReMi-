; NỐT Windows v1.1.0 NSIS Shortcut Identity Hook
; Preserves package appId (com.losslessplayer.desktop) and installation GUID
; while synchronizing Start Menu & Desktop shortcuts to NOT.exe and runtime
; AppUserModelID (com.notmusic.desktop) for clean Windows Taskbar grouping.

!macro customInstall
  ${if} ${FileExists} "$newStartMenuLink"
    Delete "$newStartMenuLink"
    CreateShortCut "$newStartMenuLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newStartMenuLink" "com.notmusic.desktop"
  ${endIf}
  ${if} ${FileExists} "$newDesktopLink"
    Delete "$newDesktopLink"
    CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newDesktopLink" "com.notmusic.desktop"
  ${endIf}
  System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
!macroend

!macro customUnInstall
  ${ifNot} ${isKeepShortcuts}
    WinShell::UninstAppUserModelId "com.notmusic.desktop"
  ${endIf}
!macroend
