#Requires AutoHotkey v2.0
; Find the Axiom (dev) window — matched by executable path so we don't
; depend on the window title (which is JS-set and may not have applied yet).
; Prints "PID\tHWND\tTITLE\tX\tY\tW\tH" or "NONE" to stdout, then exits.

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
    FileAppend "NONE`n", "*"
    ExitApp 1
}

pid := WinGetPID("ahk_id " hwnd)
title := WinGetTitle("ahk_id " hwnd)
WinGetPos &x, &y, &w, &h, "ahk_id " hwnd
FileAppend Format("{}`t{}`t{}`t{}`t{}`t{}`t{}`n", pid, hwnd, title, x, y, w, h), "*"
ExitApp 0
