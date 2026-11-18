param(
  [string]$Title = 'Export STL',
  [int]$Count = 3
)

# Dismiss a native save dialog the way a user would after Windows refused the
# chosen folder: ESC closes the "permission" message box, then ESC cancels the
# dialog itself. SymCad then keeps the export as a guaranteed file.
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class DismissNative {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint attachTo, uint attachFrom, bool attach);
}
"@

function Find-Dialog([string]$pattern, [bool]$anyVisible) {
  $script:found = [IntPtr]::Zero
  $collect = [DismissNative+EnumProc]{
    param($hWnd, $lParam)
    if ([DismissNative]::IsWindowVisible($hWnd)) {
      $text = New-Object System.Text.StringBuilder 512
      [DismissNative]::GetWindowText($hWnd, $text, 512) | Out-Null
      $name = $text.ToString()
      $cls = New-Object System.Text.StringBuilder 256
      [DismissNative]::GetClassName($hWnd, $cls, 256) | Out-Null
      if ($cls.ToString() -eq '#32770' -and ($anyVisible -or $name -like "*$pattern*")) {
        $script:found = $hWnd
      }
    }
    return $true
  }
  [DismissNative]::EnumWindows($collect, [IntPtr]::Zero) | Out-Null
  return $script:found
}

$dialog = Find-Dialog $Title $false
if ($dialog -eq [IntPtr]::Zero) { 'NODIALOG'; exit 2 }

$processId = 0
$threadId = [DismissNative]::GetWindowThreadProcessId($dialog, [ref]$processId)
$myThread = [DismissNative]::GetCurrentThreadId()
[DismissNative]::AttachThreadInput($myThread, $threadId, $true) | Out-Null
[DismissNative]::SetForegroundWindow($dialog) | Out-Null
[DismissNative]::AttachThreadInput($myThread, $threadId, $false) | Out-Null
Start-Sleep -Milliseconds 400

for ($i = 0; $i -lt $Count; $i += 1) {
  [System.Windows.Forms.SendKeys]::SendWait('{ESC}')
  Start-Sleep -Milliseconds 800
  $left = Find-Dialog $Title $false
  if ($left -eq [IntPtr]::Zero) { "DISMISSED|attempt=$($i + 1)"; exit 0 }
}
$still = Find-Dialog $Title $false
if ($still -eq [IntPtr]::Zero) { 'DISMISSED'; exit 0 }
'STILLOPEN'; exit 1
