' Sound Path - auto-start (runs silently in background)
Set fso = CreateObject("Scripting.FileSystemObject")
Set fh = fso.CreateTextFile("C:\Users\Jasontang\AppData\Roaming\reasonix\global-workspace\sound-path\autostart.log", True)
fh.WriteLine Now & " vbs started"
Set ws = CreateObject("WScript.Shell")
ws.CurrentDirectory = "C:\Users\Jasontang\AppData\Roaming\reasonix\global-workspace\sound-path"
fh.WriteLine Now & " CurrentDirectory set: " & ws.CurrentDirectory
ws.Run "cmd /c _start-hidden.bat", 0, False
fh.WriteLine Now & " Run called"
fh.Close
