# Expense Macros. Run from a fully extracted project with Windows PowerShell 5.1 or PowerShell 7.
[CmdletBinding()]
param(
    [switch]$CheckOnly,
    [switch]$Reinstall,
    [switch]$ClearCache,
    [System.Net.IPAddress]$LanIp
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Get-ExpenseNodeDirectory {
    param([string]$Version)
    $existing = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($existing) {
        $directory = Split-Path -Parent $existing.Source
        if ((Test-Path -LiteralPath (Join-Path $directory 'npm.cmd')) -and ((& $existing.Source --version) -eq "v$Version")) {
            return $directory
        }
    }

    # The official release hashes are pinned here so the downloaded ZIP is checked before it runs.
    # https://nodejs.org/dist/v24.24.0/SHASUMS256.txt
    if ($Version -ne '24.24.0') {
        throw "The Node pin changed. Install Node $Version with npm or update the verified download checksums."
    }
    $machine = $env:PROCESSOR_ARCHITEW6432
    if (-not $machine) { $machine = $env:PROCESSOR_ARCHITECTURE }
    switch ($machine) {
        'AMD64' {
            $arch = 'x64'
            $sha = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
        }
        'ARM64' {
            $arch = 'arm64'
            $sha = 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f'
        }
        default { throw 'Windows x64 or ARM64 is required.' }
    }

    $name = "node-v$Version-win-$arch"
    $homeDir = Join-Path $env:LOCALAPPDATA 'ExpenseMacros'
    $target = Join-Path $homeDir $name
    if (Test-Path -LiteralPath $target) {
        if ((Test-Path -LiteralPath (Join-Path $target 'node.exe')) -and (Test-Path -LiteralPath (Join-Path $target 'npm.cmd'))) {
            return $target
        }
        throw "The runtime in $target is incomplete. Rename that directory and retry."
    }

    Write-Host "Getting Node $Version for Windows $arch from nodejs.org..."
    [void][System.IO.Directory]::CreateDirectory($homeDir)
    $temp = Join-Path $homeDir ([guid]::NewGuid().ToString('N'))
    [void][System.IO.Directory]::CreateDirectory($temp)
    try {
        $zip = Join-Path $temp "$name.zip"
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/v$Version/$name.zip" -OutFile $zip
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha) {
            throw 'Node download failed verification. Check your connection and retry.'
        }
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $temp)
        [System.IO.Directory]::Move((Join-Path $temp $name), $target)
    }
    finally {
        # Only the new temporary download folder belongs to this run.
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
    }
    return $target
}

function Invoke-ExpenseNpm {
    param([string[]]$Arguments)
    & $npmPath @Arguments
    if ($LASTEXITCODE -ne 0) { throw "npm $($Arguments[0]) failed with code $LASTEXITCODE. See WINDOWS-SETUP.md." }
}

Push-Location -LiteralPath $PSScriptRoot
try {
    if ($env:OS -ne 'Windows_NT') { throw 'Use this launcher on Windows.' }
    foreach ($file in @('.nvmrc', 'package.json', 'package-lock.json', 'app/index.tsx', 'components/SpendingCalendar.tsx')) {
        if (-not (Test-Path -LiteralPath $file)) { throw "Missing $file. Extract the entire ZIP before starting." }
    }
    $version = (Get-Content -LiteralPath '.nvmrc' -Raw).Trim()
    $nodeDir = Get-ExpenseNodeDirectory -Version $version
    $nodePath = Join-Path $nodeDir 'node.exe'
    $npmPath = Join-Path $nodeDir 'npm.cmd'
    $env:PATH = "$nodeDir;$env:PATH"
    if ((& $nodePath --version) -ne "v$version") { throw "Expected Node $version in $nodeDir." }
    Write-Host "Expense Macros | Node $version | $nodeDir"
    $env:CI = $null
    $env:NODE_ENV = $null
    $env:EXPO_NO_DEV_MENU = '1'
    if ($LanIp) { $env:REACT_NATIVE_PACKAGER_HOSTNAME = $LanIp.IPAddressToString }

    $stamp = 'node_modules/.expense-windows-install'
    $lock = (Get-FileHash -LiteralPath 'package-lock.json' -Algorithm SHA256).Hash
    $package = (Get-FileHash -LiteralPath 'package.json' -Algorithm SHA256).Hash
    $arch = & $nodePath -p 'process.arch'
    $expected = "$version-$arch-$lock-$package"
    $ready = (Test-Path -LiteralPath 'node_modules/.bin/expo.cmd') -and
             (Test-Path -LiteralPath $stamp) -and
             ((Get-Content -LiteralPath $stamp -Raw).Trim() -eq $expected)
    if ($Reinstall -or -not $ready) {
        Write-Host 'Installing the locked dependencies. The first run may take a few minutes.'
        Invoke-ExpenseNpm -Arguments @('ci', '--include=dev', '--include=optional', '--no-fund', '--no-audit')
    }
    if ($CheckOnly -or $Reinstall -or -not $ready) {
        Invoke-ExpenseNpm -Arguments @('run', 'typecheck')
        Invoke-ExpenseNpm -Arguments @('test')
        Set-Content -LiteralPath $stamp -Value $expected -Encoding Ascii
    }
    if (-not $CheckOnly) {
        Write-Host 'Connect the iPhone to the same Wi-Fi, then scan the new QR with Camera.'
        Write-Host 'Leave this window open. Press Ctrl+C to stop Metro.'
        $launch = @('start', '--', '--go', '--lan', '--port', '8091')
        if ($ClearCache) { $launch += '--clear' }
        Invoke-ExpenseNpm -Arguments $launch
    }
}
finally {
    Pop-Location
}
