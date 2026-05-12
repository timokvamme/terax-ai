#Requires AutoHotkey v2.0
; List all child controls + classes of the Axiom (dev) window.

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

ctrls := WinGetControlsHwnd("ahk_id " hwnd)
out := "WIN " hwnd " title=" WinGetTitle("ahk_id " hwnd) "`n"
for c in ctrls {
    cls := WinGetClass("ahk_id " c)
    txt := ""
    try txt := WinGetTitle("ahk_id " c)
    out .= "  child " c " class=" cls " text=" txt "`n"
}
FileAppend out, "*"
ExitApp 0
