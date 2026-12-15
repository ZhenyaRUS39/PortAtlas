param([string]$WebView2="$env:USERPROFILE\.nuget\packages\microsoft.web.webview2\1.0.3650.58",
      [string]$Python='python')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
& ./build.ps1 -TestBuild -WebView2 $WebView2 -Python $Python
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /platform:x64 /codepage:65001 /out:.local\test\StartupTest.exe tools\StartupTest.cs
if ($LASTEXITCODE){throw 'Could not build startup test'}
& ./.local/test/StartupTest.exe
if ($LASTEXITCODE){throw 'Startup test failed'}
