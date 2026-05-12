#Requires AutoHotkey v2.0
; Click in the terminal area, then hit Enter several times to provoke a
; fresh prompt cycle from PowerShell.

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
WinGetPos &x, &y, &w, &h, "ahk_id " hwnd

; Click solidly in the middle of the workspace area.
clickX := x + w / 2
clickY := y + h / 2
Click clickX, clickY
Sleep 200
; Send several Enters; each triggers PowerShell to re-prompt.
Loop 3 {
    Send "{Enter}"
    Sleep 200
}
FileAppend Format("OK clicks=({},{}) hwnd={}`n", clickX, clickY, hwnd), "*"
ExitApp 0
