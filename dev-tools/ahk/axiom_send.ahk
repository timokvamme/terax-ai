#Requires AutoHotkey v2.0
; Send text or a key combo to the Axiom (dev) window.
; Usage:
;   AutoHotkey64.exe axiom_send.ahk text "Hello world"
;   AutoHotkey64.exe axiom_send.ahk keys "^r"          ; Ctrl+R
;   AutoHotkey64.exe axiom_send.ahk keys "^+i"         ; Ctrl+Shift+I
;   AutoHotkey64.exe axiom_send.ahk keys "^d"          ; Ctrl+D
;   AutoHotkey64.exe axiom_send.ahk type "echo hi{Enter}"
;
; Prints "OK" + win info or "ERR <reason>" then exits.

if A_Args.Length < 1 {
    FileAppend "ERR missing-mode`n", "*"
    ExitApp 2
}

mode := A_Args[1]
payload := A_Args.Length >= 2 ? A_Args[2] : ""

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
Sleep 80

switch mode {
    case "text":
        SendText payload
    case "type":
        Send payload
    case "keys":
        Send payload
    default:
        FileAppend "ERR bad-mode " mode "`n", "*"
        ExitApp 2
}

FileAppend Format("OK mode={} hwnd={} title={}`n", mode, hwnd, WinGetTitle("ahk_id " hwnd)), "*"
ExitApp 0
