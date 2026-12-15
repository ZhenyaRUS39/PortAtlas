param(
    [switch]$TestBuild,
    [string]$Python='python',
    [string]$Modules="$PSScriptRoot\node_modules",
    [string]$WebView2="$env:USERPROFILE\.nuget\packages\microsoft.web.webview2\1.0.3650.58"
)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:NODE_PATH=$Modules
$wv=$WebView2
if(!(Test-Path "$wv\lib\net462\Microsoft.Web.WebView2.Core.dll")){
    throw 'Restore Microsoft.Web.WebView2 1.0.3650.58 as described in README.md'
}
$dir=if($TestBuild){'.local\test'}else{'.'}
New-Item -ItemType Directory -Force '.local' | Out-Null
if($TestBuild){ New-Item -ItemType Directory -Force $dir | Out-Null }
node tools/icons.cjs
if($LASTEXITCODE){throw 'icons'}
$assets=if($TestBuild){'.local\test-assets.zip'}else{'.local\assets.zip'}
& $Python tools/package.py $env:NODE_PATH $dir $assets
if($LASTEXITCODE){throw 'assets'}
Copy-Item "$wv\lib\net462\Microsoft.Web.WebView2.Core.dll","$wv\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$wv\runtimes\win-x64\native\WebView2Loader.dll" -Destination $dir
Copy-Item "$wv\LICENSE.txt" "$dir\Licenses\WebView2.txt"
Add-Type -AssemblyName System.Drawing
$canvas=New-Object System.Drawing.Bitmap 64,64
$g=[Drawing.Graphics]::FromImage($canvas)
$g.SmoothingMode='AntiAlias'
$g.FillEllipse([Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#10344b')),1,1,62,62)
$pen=[Drawing.Pen]::new([Drawing.Color]::White,4)
$pen.StartCap='Round'
$pen.EndCap='Round'
$g.DrawEllipse($pen,26,10,12,12)
$g.DrawLine($pen,32,22,32,50)
$g.DrawLine($pen,22,28,42,28)
$pen.Color=[Drawing.ColorTranslator]::FromHtml('#53d6c3')
$g.DrawArc($pen,14,16,36,35,13,154)
$g.DrawLine($pen,14,37,21,39)
$g.DrawLine($pen,50,37,43,39)
$icon=[Drawing.Icon]::FromHandle($canvas.GetHicon())
$stream=[IO.File]::Create("$PSScriptRoot\.local\atlas.ico")
$icon.Save($stream)
$stream.Dispose()
$g.Dispose()
$canvas.Dispose()
$defs=if($TestBuild){'/define:TEST'}else{'/optimize+'}
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:winexe /codepage:65001 /platform:x64 /win32icon:.local\atlas.ico $defs "/out:$dir\PortAtlas.exe" "/resource:$assets,assets" /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Xml.Linq.dll "/r:$dir\Microsoft.Web.WebView2.Core.dll" "/r:$dir\Microsoft.Web.WebView2.WinForms.dll" PortAtlas.cs Preview.cs ArchiveIndex.cs Locations.cs StartupScreen.cs
if($LASTEXITCODE){ throw 'Build failed' }
if($TestBuild){
    Copy-Item Readme.txt -Destination $dir
}else{
    $runtimeFiles='PortAtlas.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','Readme.txt','Licenses'
    Compress-Archive -LiteralPath $runtimeFiles -DestinationPath PortAtlas-2024-Windows-x64.zip -CompressionLevel Optimal -Force
}
Get-ChildItem "$dir\PortAtlas.exe" | Format-Table Name,Length


