param(
  [string]$Title = '',
  [string]$Text = '',
  [switch]$List,
  [switch]$Cancel
)

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class WinApi {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
"@

$found = New-Object System.Collections.ArrayList
$collect = [WinApi+EnumProc]{
  param($hWnd, $lParam)
  if ([WinApi]::IsWindowVisible($hWnd)) {
    $text = New-Object System.Text.StringBuilder 512
    [WinApi]::GetWindowText($hWnd, $text, 512) | Out-Null
    $name = $text.ToString()
    if ($name.Length -gt 0) {
      $cls = New-Object System.Text.StringBuilder 256
      [WinApi]::GetClassName($hWnd, $cls, 256) | Out-Null
      [void]$found.Add([pscustomobject]@{ Handle = $hWnd; Class = $cls.ToString(); Title = $name })
    }
  }
  return $true
}
[WinApi]::EnumWindows($collect, [IntPtr]::Zero) | Out-Null

if ($List -or $Title.Length -eq 0) {
  $found | ForEach-Object { "WINDOW|$($_.Class)|$($_.Title)" }
  exit 0
}

$patterns = $Title.Split('|')
$match = $found | Where-Object {
  $windowTitle = $_.Title
  $patterns | Where-Object { $windowTitle -like "*$_*" }
} | Select-Object -First 1
if (-not $match) {
  "NOTFOUND|$Title"
  $found | ForEach-Object { "WINDOW|$($_.Class)|$($_.Title)" }
  exit 2
}

[WinApi]::BringWindowToTop($match.Handle) | Out-Null
[WinApi]::SetForegroundWindow($match.Handle) | Out-Null
Start-Sleep -Milliseconds 500

if ($Cancel) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.SendKeys]::SendWait('{ESC}')
  Start-Sleep -Milliseconds 400
  "CANCELED|$($match.Class)|$($match.Title)"
  exit 0
}

if ($Text.Length -gt 0) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.SendKeys]::SendWait($Text)
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Start-Sleep -Milliseconds 400
}

"FOUND|$($match.Class)|$($match.Title)"
exit 0
