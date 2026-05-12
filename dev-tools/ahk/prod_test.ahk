#Requires AutoHotkey v2.0
; Test typing in the installed PROD terax to prove AHK can deliver keys.

prodExe := "C:\Users\Raven\AppData\Local\Terax\terax.exe"
SetTitleMatchMode 2

hwnd := 0
for id in WinGetList("ahk_exe " prodExe) {
    if WinGetTitle("ahk_id " id) != "" {
        hwnd := id
        break
    }
}
if !hwnd {
    FileAppend "ERR no-window`n", "*"
    ExitApp 1
}

if WinGetMinMax("ahk_id " hwnd) = -1
    WinRestore("ahk_id " hwnd)
WinActivate("ahk_id " hwnd)
WinWaitActive("ahk_id " hwnd, , 2)
Sleep 400

WinGetPos &x, &y, &w, &h, "ahk_id " hwnd

; Click in middle of terminal area (past sidebar)
Click x + w / 2, y + h / 2
Sleep 200

SendMode "Input"
SetKeyDelay 30, 30
SendInput "echo HELLO_PROD_TEST"
Sleep 200
SendInput "{Enter}"
Sleep 400

FileAppend Format("OK prod-typed clicked=({},{}) hwnd={}`n", x+w/2, y+h/2, hwnd), "*"
ExitApp 0
