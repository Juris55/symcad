' SymCad - compatibility launcher.
'
' Older shortcuts point at this file. Instead of starting Electron directly
' (which focused an already-open old build), hand over to SymCad.bat: it
' rebuilds when needed, closes the previous window and starts the current build.
Option Explicit

Dim shell, fso, here, bat
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
here = fso.GetParentFolderName(WScript.ScriptFullName)
bat = here & "\SymCad.bat"

If Not fso.FileExists(bat) Then
  MsgBox "SymCad launcher is missing:" & vbCrLf & bat, 16, "SymCad"
  WScript.Quit 1
End If

shell.CurrentDirectory = here
' 0 = hidden console, False = do not wait for the batch to finish.
shell.Run """" & bat & """", 0, False
