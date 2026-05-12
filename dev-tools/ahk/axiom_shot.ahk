#Requires AutoHotkey v2.0
; Capture the Axiom (dev) window into a PNG.
; Forces it to topmost briefly to ensure no occluding windows.
;
; Usage:  AutoHotkey64.exe axiom_shot.ahk "C:\out.png"

if A_Args.Length < 1 {
    FileAppend "ERR missing-out-path`n", "*"
    ExitApp 2
}
outPath := A_Args[1]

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

; Restore if minimized, push to topmost, activate.
if WinGetMinMax("ahk_id " hwnd) = -1
    WinRestore("ahk_id " hwnd)
WinSetAlwaysOnTop true, "ahk_id " hwnd
WinActivate("ahk_id " hwnd)
WinWaitActive("ahk_id " hwnd, , 2)
Sleep 400

WinGetPos &x, &y, &w, &h, "ahk_id " hwnd

; Capture via PowerShell GDI.
psCmd := Format('
(
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap {1},{2}
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen({3},{4},0,0,$bmp.Size)
$bmp.Save("{5}", [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
)', w, h, x, y, StrReplace(outPath, "\", "\\"))

shellArgs := '-NoProfile -NonInteractive -Command "' StrReplace(psCmd, '"', '\"') '"'
RunWait Format('powershell.exe {1}', shellArgs), , "Hide"

; Restore non-topmost state so we don't leave it pinned.
WinSetAlwaysOnTop false, "ahk_id " hwnd

if FileExist(outPath) {
    FileAppend Format("OK {} ({}x{} @ {},{}) hwnd={}`n", outPath, w, h, x, y, hwnd), "*"
    ExitApp 0
} else {
    FileAppend Format("ERR screenshot-failed dest={}`n", outPath), "*"
    ExitApp 3
}
