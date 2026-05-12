#Requires AutoHotkey v2.0
; Try sending keys via ControlSend directly to the Chrome render widget,
; bypassing OS focus. PostMessage-based — works for some webview surfaces.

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

; Find the Chrome render widget child
chromeHost := 0
ctrls := WinGetControlsHwnd("ahk_id " hwnd)
for c in ctrls {
    cls := WinGetClass("ahk_id " c)
    if (cls = "Chrome_RenderWidgetHostHWND") {
        chromeHost := c
        break
    }
}
if !chromeHost {
    FileAppend "ERR no-chrome-host`n", "*"
    ExitApp 2
}

WinActivate("ahk_id " hwnd)
WinWaitActive("ahk_id " hwnd, , 2)
Sleep 200

; Focus the Chrome host explicitly
try ControlFocus("ahk_id " chromeHost)
Sleep 100

; Send via ControlSend (uses PostMessage)
ControlSend "echo POST_TEST_" A_TickCount, , "ahk_id " chromeHost
Sleep 200
ControlSend "{Enter}", , "ahk_id " chromeHost
Sleep 300

FileAppend Format("OK chromeHost={} typed via ControlSend`n", chromeHost), "*"
ExitApp 0
