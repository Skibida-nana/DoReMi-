$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$cargo = Get-Command cargo -ErrorAction SilentlyContinue
$cargoPath = if ($cargo) { $cargo.Source } else { Join-Path $env:USERPROFILE '.cargo/bin/cargo.exe' }

Push-Location (Join-Path $workspace 'native')
try {
    & $cargoPath build --offline --locked --release --target x86_64-pc-windows-msvc -p not-windows
    if ($LASTEXITCODE -ne 0) { throw 'Native addon build failed' }
    New-Item -ItemType Directory -Force target/nrc04 | Out-Null
    Copy-Item -LiteralPath target/x86_64-pc-windows-msvc/release/not_windows.dll -Destination target/nrc04/addon.node -Force
} finally {
    Pop-Location
}

Push-Location $workspace
try {
    node node_modules/electron-vite/bin/electron-vite.js build --config electron.vite.nrc04.config.ts
    if ($LASTEXITCODE -ne 0) { throw 'Experimental Electron build failed' }
    node node_modules/electron-builder/cli.js --config scripts/nrc09-uat-fix1/electron-builder.yml --win --x64 --dir --publish never
    if ($LASTEXITCODE -ne 0) { throw 'Experimental Electron packaging failed' }
} finally {
    Pop-Location
}
