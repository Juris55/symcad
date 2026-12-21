param(
  [string]$Title,
  [string]$Path = '',
  [string]$Extension = '.symcad',
  [switch]$Save
)

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class NativeWindows {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  public delegate bool ChildProc(IntPtr hWnd, IntPtr lParam);
  public struct RECT { public int Left, Top, Right, Bottom; }
  public struct POINT { public int X, Y; }
  public struct GUITHREADINFO {
    public int cbSize;
    public int flags;
    public IntPtr hwndActive;
    public IntPtr hwndFocus;
    public IntPtr hwndCapture;
    public IntPtr hwndMenuOwner;
    public IntPtr hwndMoveSize;
    public IntPtr hwndCaret;
    public RECT rcCaret;
  }
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint attachTo, uint attachFrom, bool attach);
  [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetGUIThreadInfo(uint threadId, ref GUITHREADINFO info);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageW")] public static extern IntPtr SendMessageGetText(IntPtr hWnd, uint msg, IntPtr wParam, StringBuilder lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr hParent, ChildProc cb, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr hDlg, int id);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT point);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageW")] public static extern IntPtr SendMessageText(IntPtr hWnd, uint msg, IntPtr wParam, string lParam);
  [DllImport("user32.dll", EntryPoint = "SendMessageW")] public static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
}
"@

$handle = [IntPtr]::Zero
$handleTitle = ''
$patterns = $Title.Split('|')
$collect = [NativeWindows+EnumProc]{
  param($hWnd, $lParam)
  if ([NativeWindows]::IsWindowVisible($hWnd)) {
    $text = New-Object System.Text.StringBuilder 512
    [NativeWindows]::GetWindowText($hWnd, $text, 512) | Out-Null
    $name = $text.ToString()
    $cls = New-Object System.Text.StringBuilder 256
    [NativeWindows]::GetClassName($hWnd, $cls, 256) | Out-Null
    if ($cls.ToString() -eq '#32770' -and ($patterns | Where-Object { $name -like "*$_*" })) {
      $script:handle = $hWnd
      $script:handleTitle = $name
    }
  }
  return $true
}
[NativeWindows]::EnumWindows($collect, [IntPtr]::Zero) | Out-Null
if ($handle -eq [IntPtr]::Zero) { 'NODIALOG|' + $Title; exit 2 }
'FOUND|' + $handleTitle

$children = New-Object System.Collections.ArrayList
$childCb = [NativeWindows+ChildProc]{
  param($hWnd, $lParam)
  $cls = New-Object System.Text.StringBuilder 128
  [NativeWindows]::GetClassName($hWnd, $cls, 128) | Out-Null
  [void]$children.Add([pscustomobject]@{ Handle = $hWnd; Class = $cls.ToString(); Id = [NativeWindows]::GetDlgCtrlID($hWnd) })
  return $true
}
[NativeWindows]::EnumChildWindows($handle, $childCb, [IntPtr]::Zero) | Out-Null

$editIds = ($children | Where-Object { $_.Class -eq 'Edit' } | ForEach-Object { $_.Id }) -join ','
"EDITS|$editIds"
$nameBox = [IntPtr]::Zero
foreach ($child in $children) {
  if ($child.Class -eq 'Edit' -and ($child.Id -in @(1001, 1148))) { $nameBox = $child.Handle; break }
}
if ($nameBox -eq [IntPtr]::Zero) {
  foreach ($child in $children) {
    if ($child.Class -eq 'Edit' -and $child.Id -ne 41477 -and $child.Id -ne 0) { $nameBox = $child.Handle; break }
  }
}
$okButton = [NativeWindows]::GetDlgItem($handle, 1)
"CONTROLS|nameBox=$nameBox|okButton=$okButton"
if ($Path.Length -eq 0) { exit 0 }
if ($nameBox -eq [IntPtr]::Zero) { 'NOEDIT'; exit 4 }

Start-Sleep -Milliseconds 600
# A Save As dialog starts with the suggested file name in the edit box. When the
# caller passes a folder, type the full file path so Enter saves even if the
# dialog is already in that folder. Folder pickers have no file name here.
$initialText = New-Object System.Text.StringBuilder 512
[NativeWindows]::SendMessageGetText($nameBox, 0x000D, [IntPtr]512, $initialText) | Out-Null
$initialName = $initialText.ToString().Trim()
$inputPath = $Path
if ($Save -and (Test-Path -LiteralPath $Path -PathType Container) -and $initialName -and $initialName -notmatch '[\\/:*?"<>|]') {
  if ($initialName -notmatch '\.[A-Za-z0-9]+$') { $initialName += $Extension }
  $inputPath = Join-Path $Path $initialName
}
$processId = 0
$threadId = [NativeWindows]::GetWindowThreadProcessId($handle, [ref]$processId)
$myThread = [NativeWindows]::GetCurrentThreadId()

function Focus-NameBox {
  [NativeWindows]::AttachThreadInput($myThread, $threadId, $true) | Out-Null
  [NativeWindows]::SetForegroundWindow($handle) | Out-Null
  [NativeWindows]::SetFocus($nameBox) | Out-Null
  [NativeWindows]::AttachThreadInput($myThread, $threadId, $false) | Out-Null
  Start-Sleep -Milliseconds 300
  $info = New-Object NativeWindows+GUITHREADINFO
  $info.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf($info)
  [NativeWindows]::GetGUIThreadInfo($threadId, [ref]$info) | Out-Null
  return ($info.hwndFocus -eq $nameBox)
}

$focus = Focus-NameBox
if (-not $focus) {
  # Second attempt: click the box like a user would.
  $rect = New-Object NativeWindows+RECT
  if ([NativeWindows]::GetWindowRect($nameBox, [ref]$rect)) {
    [NativeWindows]::SetCursorPos([int](($rect.Left + $rect.Right) / 2), [int](($rect.Top + $rect.Bottom) / 2)) | Out-Null
    Start-Sleep -Milliseconds 200
    [NativeWindows]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    [NativeWindows]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 400
  }
  $focus = Focus-NameBox
}
"FOCUS|$focus"

$typed = 'keys'
if ($focus) {
  [System.Windows.Forms.SendKeys]::SendWait('^a')
  Start-Sleep -Milliseconds 150
  [System.Windows.Forms.SendKeys]::SendWait($inputPath)
  Start-Sleep -Milliseconds 400
  # The first Enter sometimes only closes the name autocomplete list.
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Start-Sleep -Milliseconds 350
  if ([NativeWindows]::IsWindow($handle)) { [System.Windows.Forms.SendKeys]::SendWait('{ENTER}') }
} else {
  [NativeWindows]::SendMessageText($nameBox, 0x000C, [IntPtr]::Zero, $inputPath) | Out-Null
  $typed = 'settext'
}
Start-Sleep -Milliseconds 1200

$state = 'closed'
if ([NativeWindows]::IsWindow($handle)) {
  $state = 'open'
  if ($typed -eq 'keys') {
    [NativeWindows]::SendMessageText($nameBox, 0x000C, [IntPtr]::Zero, $inputPath) | Out-Null
    Start-Sleep -Milliseconds 300
    if ($okButton -ne [IntPtr]::Zero) { [NativeWindows]::SendMessage($okButton, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null }
    Start-Sleep -Milliseconds 1000
    if (-not [NativeWindows]::IsWindow($handle)) { $state = 'closed-after-settext' }
  }
  if ([NativeWindows]::IsWindow($handle)) {
    $text = New-Object System.Text.StringBuilder 512
    [NativeWindows]::SendMessageGetText($nameBox, 0x000D, [IntPtr]512, $text) | Out-Null
    "TEXT|$($text.ToString())"
  }
}
"RESULT|typed=$typed|focus=$focus|$state"
if ($state -eq 'open') { exit 3 }
exit 0
