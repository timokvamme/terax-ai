#Requires AutoHotkey v2.0
if A_Args.Length < 1 {
    FileAppend "ERR missing-out-path`n", "*"
    ExitApp 2
}
outPath := A_Args[1]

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
WinSetAlwaysOnTop true, "ahk_id " hwnd
WinActivate("ahk_id " hwnd)
WinWaitActive("ahk_id " hwnd, , 2)
Sleep 400
WinGetPos &x, &y, &w, &h, "ahk_id " hwnd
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
WinSetAlwaysOnTop false, "ahk_id " hwnd
if FileExist(outPath) {
    FileAppend Format("OK {} ({}x{} @ {},{}) hwnd={}`n", outPath, w, h, x, y, hwnd), "*"
    ExitApp 0
} else {
    FileAppend "ERR screenshot-failed`n", "*"
    ExitApp 3
}
