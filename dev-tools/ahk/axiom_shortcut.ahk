#Requires AutoHotkey v2.0
; Send arbitrary shortcut to Axiom.
; Usage: axiom_shortcut.ahk "^b"

if A_Args.Length < 1 {
    FileAppend "ERR missing-keys`n", "*"
    ExitApp 2
}
keys := A_Args[1]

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
Sleep 250
SendMode "Input"
SendInput keys
Sleep 400
FileAppend Format("OK sent={} hwnd={}`n", keys, hwnd), "*"
ExitApp 0
