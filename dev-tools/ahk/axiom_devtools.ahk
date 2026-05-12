#Requires AutoHotkey v2.0
axiomExe := "C:\code\projects\axiom\src-tauri\target\debug\terax.exe"
SetTitleMatchMode 2
hwnd := 0
for id in WinGetList("ahk_exe " axiomExe) {
    if WinGetTitle("ahk_id " id) != "" {
        hwnd := id
        break
    }
}
if !hwnd {
    FileAppend "ERR no-window`n", "*"
    ExitApp 1
}
WinActivate("ahk_id " hwnd)
WinWaitActive("ahk_id " hwnd, , 2)
Sleep 200
; Try F12 first
Send "{F12}"
Sleep 500
; Also try Ctrl+Shift+I as fallback
Send "^+i"
Sleep 600
FileAppend "OK devtools-toggled hwnd=" hwnd "`n", "*"
ExitApp 0
