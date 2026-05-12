#Requires AutoHotkey v2.0
; Try several AHK input methods to send a key combo, in case Chromium
; rejects some forms of synthetic input.
;
; Usage:  axiom_keys_multi.ahk "^d" Input|Event|ControlSend|Down|All
;
; Reports which method was used.

if A_Args.Length < 1 {
    FileAppend "ERR missing-keys`n", "*"
    ExitApp 2
}
keys := A_Args[1]
method := A_Args.Length >= 2 ? A_Args[2] : "All"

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
chromeHost := 0
for c in WinGetControlsHwnd("ahk_id " hwnd) {
    if WinGetClass("ahk_id " c) = "Chrome_RenderWidgetHostHWND" {
        chromeHost := c
        break
    }
}
WinActivate("ahk_id " hwnd)
WinWaitActive("ahk_id " hwnd, , 2)
Sleep 250
WinGetPos &x, &y, &w, &h, "ahk_id " hwnd
Click x + w / 2, y + h / 2
Sleep 250

tried := []

tryMethod(name, fn) {
    global tried
    try {
        fn()
        tried.Push(name)
    } catch as e {
        tried.Push(name " (err: " e.Message ")")
    }
    Sleep 250
}

methodInput() {
    SendMode "Input"
    SendInput keys
}
methodEvent() {
    SendMode "Event"
    SetKeyDelay 50, 30
    Send keys
}
methodDown() {
    ; explicit Ctrl down / key / Ctrl up — bypass SendMode behavior.
    if SubStr(keys, 1, 1) = "^" {
        Send "{Ctrl down}"
        Send SubStr(keys, 2)
        Send "{Ctrl up}"
    } else {
        Send keys
    }
}
methodControlSend() {
    if chromeHost {
        ControlSend keys, , "ahk_id " chromeHost
    }
}

if method = "Input" or method = "All" {
    tryMethod("SendInput", methodInput)
}
if method = "Event" or method = "All" {
    tryMethod("SendEvent", methodEvent)
}
if method = "Down" or method = "All" {
    tryMethod("Send{Ctrl down}", methodDown)
}
if method = "ControlSend" or method = "All" {
    tryMethod("ControlSend", methodControlSend)
}

result := ""
for m in tried {
    result .= m " | "
}
FileAppend Format("OK methods={} hwnd={} chromeHost={}`n", result, hwnd, chromeHost), "*"
ExitApp 0
