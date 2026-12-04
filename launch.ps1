$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Initialize-HomeDesignerDirectory {
    param([string] $Parent, [string] $Name)

    $location = Join-Path $Parent $Name
    if (-not (Test-Path -LiteralPath $location)) {
        New-Item -ItemType Directory -Path $location | Out-Null
    }
    $item = Get-Item -LiteralPath $location -Force
    if (-not $item.PSIsContainer -or ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
        throw "The project needs a local directory at $location."
    }
    return $item.FullName
}

try {
    $homeDesignerLocal = Initialize-HomeDesignerDirectory -Parent $PSScriptRoot -Name '.local'
    $homeDesignerTemp = Initialize-HomeDesignerDirectory -Parent $homeDesignerLocal -Name 'temp'
    $homeDesignerNpmCache = Initialize-HomeDesignerDirectory -Parent $homeDesignerLocal -Name 'npm-cache'
    Initialize-HomeDesignerDirectory -Parent $PSScriptRoot -Name 'node_modules' | Out-Null
    Initialize-HomeDesignerDirectory -Parent $PSScriptRoot -Name 'dist' | Out-Null

    $env:TEMP = $homeDesignerTemp
    $env:TMP = $homeDesignerTemp
    $env:npm_config_cache = $homeDesignerNpmCache
    $env:npm_config_update_notifier = 'false'
    $node = (Get-Command node.exe).Source
    $npm = (Get-Command npm.cmd).Source

    $modules = Join-Path $PSScriptRoot 'node_modules'
    if (-not (Test-Path -LiteralPath (Join-Path $modules '.bin/vite.cmd')) -or
        -not (Test-Path -LiteralPath (Join-Path $modules 'fflate/package.json'))) {
        Write-Host 'Installing the local editor dependencies...'
        & $npm ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'The editor dependencies could not be installed.' }
    }
    & $npm run build
    if ($LASTEXITCODE -ne 0) { throw 'The editor build failed.' }

    & $node (Join-Path $PSScriptRoot 'server.mjs') --open
    exit $LASTEXITCODE
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
