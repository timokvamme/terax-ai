#Requires AutoHotkey v2.0
; Click in the middle of the Axiom (dev) workspace pane (well past the
; left sidebar), then send a marker string + Enter.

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

if WinGetMinMax("ahk_id " hwnd) = -1
    WinRestore("ahk_id " hwnd)
WinActivate("ahk_id " hwnd)
WinWaitActive("ahk_id " hwnd, , 2)
Sleep 250

WinGetPos &x, &y, &w, &h, "ahk_id " hwnd

; Aim for the middle of the workspace pane: sidebar ~210px wide, so click
; safely past it. Take y in the middle of the visible content area.
clickX := x + 700
clickY := y + 500

MouseMove clickX, clickY, 0
Sleep 50
Click clickX, clickY
Sleep 120
Click clickX, clickY
Sleep 120

; Use SendInput for reliable key delivery to webview controls.
SendMode "Input"
SetKeyDelay 30, 30
SendInput "echo AHK_TYPING_TEST"
Sleep 200
SendInput "{Enter}"
Sleep 400

FileAppend Format("OK clicked=({},{}) hwnd={} winRect=({},{},{},{})`n", clickX, clickY, hwnd, x, y, w, h), "*"
ExitApp 0
