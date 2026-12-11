# Install Fahh Familiar (the Fahh coding agent as a chat in VS Code and VS Code-like editors) on Windows.
#   irm https://arnav1771.github.io/fahh-familiar/install.ps1 | iex
# Installs the extension into every editor it finds (code, code-insiders, codium, cursor, windsurf).
# Fahh Familiar runs fahh-agent from Fahh Editor 0.8.8 or newer. Set $env:FAHH_WITH_AGENT = "1" to install that too.
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$base = if ($env:FAHH_EXT_BASE) { $env:FAHH_EXT_BASE } else { "https://fahhide.duckdns.org/vscode" }
$meta = Invoke-RestMethod -Uri "$base/latest.json"
$baseHost = ([Uri]$base).Host
$u = [Uri]$meta.url
if ($u.Scheme -ne "https" -or $u.Host -ne $baseHost -or -not $u.AbsolutePath.EndsWith(".vsix")) { throw "fahh-familiar install: refusing a download address that is not an https .vsix on $baseHost" }
$file = Join-Path $env:TEMP (Split-Path $meta.url -Leaf)
Write-Host "Downloading Fahh Familiar $($meta.version) ..."
Invoke-WebRequest -Uri $meta.url -OutFile $file -UseBasicParsing
$done = 0
foreach ($cli in "code", "code-insiders", "codium", "vscodium", "cursor", "windsurf") {
  if (Get-Command $cli -ErrorAction SilentlyContinue) {
    $out = & $cli --install-extension $file --force 2>&1
    if ($LASTEXITCODE -eq 0) { Write-Host "Installed in $cli"; $done++ } else { Write-Host "Could not install in ${cli}: $($out | Select-Object -Last 1)" }
  }
}
if ($done -eq 0) {
  $keep = Join-Path $HOME "fahh-local-chat.vsix"; Copy-Item $file $keep -Force
  Write-Host "No editor command found on PATH. The file is saved at $keep."
  Write-Host "In your editor: Extensions, the ... menu, Install from VSIX."
}
Remove-Item $file -ErrorAction SilentlyContinue
if (-not (Get-Command fahh-agent -ErrorAction SilentlyContinue) -and -not (Get-Command fahh -ErrorAction SilentlyContinue)) {
  if ($env:FAHH_WITH_AGENT -eq "1") { Write-Host "Installing Fahh Editor (the agent) ..."; irm https://arnav1771.github.io/fahh-agent/install.ps1 | iex }
  else {
    Write-Host ""
    Write-Host "Fahh Familiar needs Fahh Editor 0.8.8 or newer (it runs fahh-agent). Install it with:"
    Write-Host "  irm https://arnav1771.github.io/fahh-agent/install.ps1 | iex"
  }
}
Write-Host "Restart your editor, then open Fahh Familiar from the activity bar."
