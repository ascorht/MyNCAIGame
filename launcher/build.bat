@echo off
rem Builds FirewallKnight.exe into the game folder using the .NET Framework C# compiler built into Windows.
setlocal
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
if not exist "%CSC%" (
  echo C# compiler not found. Install .NET Framework 4.x.
  exit /b 1
)
"%CSC%" /nologo /target:winexe /optimize+ /codepage:65001 /win32icon:"%~dp0icon.ico" /out:"%~dp0..\FirewallKnight.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "%~dp0Launcher.cs"
endlocal
