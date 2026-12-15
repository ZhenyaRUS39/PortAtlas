$ErrorActionPreference='Stop'
$base=Join-Path $PSScriptRoot '..\.local'
New-Item -ItemType Directory -Force -Path $base | Out-Null
$package=Join-Path $base 'webview2.zip'
$version='1.0.3650.58'
$source="https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
Invoke-WebRequest -Uri $source -OutFile $package
if((Get-FileHash -Algorithm SHA256 -LiteralPath $package).Hash -ne '911A472128C82AC8BAA0C486C23342CC9DD6E7DC50D754E676726642CA065C60'){
    throw 'Unexpected SHA-256 for Microsoft.Web.WebView2'
}
Expand-Archive -LiteralPath $package -DestinationPath (Join-Path $base 'webview2') -Force
