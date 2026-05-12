#Requires AutoHotkey v2.0
; Send Ctrl+D to the Axiom window to trigger pane split right.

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

; Click into terminal first to ensure focus.
WinGetPos &x, &y, &w, &h, "ahk_id " hwnd
Click x + w / 2, y + h / 2
Sleep 200

SendMode "Input"
SendInput "^d"
Sleep 400

FileAppend Format("OK Ctrl+D sent to hwnd={}`n", hwnd), "*"
ExitApp 0
