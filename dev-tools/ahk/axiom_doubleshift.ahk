#Requires AutoHotkey v2.0
; Press Shift twice quickly to trigger the Axiom command palette.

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
Sleep 250
WinGetPos &x, &y, &w, &h, "ahk_id " hwnd
Click x + w / 2, y + h / 2
Sleep 200

; Two shift presses within ~200ms.
SendMode "Input"
Send "{Shift down}"
Send "{Shift up}"
Sleep 120
Send "{Shift down}"
Send "{Shift up}"
Sleep 500

FileAppend Format("OK double-shift sent hwnd={}`n", hwnd), "*"
ExitApp 0
