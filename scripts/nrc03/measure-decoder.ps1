param(
    [Parameter(Mandatory = $true)][string]$Fixture,
    [string]$Report = 'qa/logs/nrc03/decoder-benchmark.json',
    [ValidateRange(1, 10000)][int]$Runs = 100
)
$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$cargo = Get-Command cargo -ErrorAction SilentlyContinue
$cargoPath = if ($cargo) { $cargo.Source } else { Join-Path $env:USERPROFILE '.cargo/bin/cargo.exe' }
$fixturePath = (Resolve-Path -LiteralPath $Fixture).Path
$reportPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Report)
$resultDirectory = Split-Path -Parent $reportPath
New-Item -ItemType Directory -Force -Path $resultDirectory | Out-Null
$stdout = Join-Path $resultDirectory ("decoder-" + [guid]::NewGuid() + ".tmp")
Push-Location (Join-Path $workspace 'native')
try {
    & $cargoPath build --offline --locked --release -p not-audio --example decoder_bench
    if ($LASTEXITCODE -ne 0) { throw 'Decoder benchmark build failed' }
    $program = (Resolve-Path 'target/release/examples/decoder_bench.exe').Path
    $proc = Start-Process -FilePath $program -ArgumentList ('"' + $fixturePath + '"'),$Runs -RedirectStandardOutput $stdout -WindowStyle Hidden -PassThru
    $null = $proc.Handle
    $observedWorkingSet = 0L
    $observedCpuMs = 0.0
    while (!$proc.HasExited) {
        $proc.Refresh()
        try {
            $observedWorkingSet = [Math]::Max($observedWorkingSet, $proc.WorkingSet64)
            $observedCpuMs = [Math]::Max($observedCpuMs, $proc.TotalProcessorTime.TotalMilliseconds)
        } catch {
            if (!$proc.HasExited) { throw }
        }
        Start-Sleep -Milliseconds 10
    }
    $proc.WaitForExit()
    if ($proc.ExitCode -ne 0) { throw "Decoder benchmark exited $($proc.ExitCode)" }
    $result = Get-Content -LiteralPath $stdout -Raw | ConvertFrom-Json
    $result | Add-Member -NotePropertyName observedPeakWorkingSetBytes -NotePropertyValue $observedWorkingSet
    $result | Add-Member -NotePropertyName observedCpuMs -NotePropertyValue $observedCpuMs
    $result | Add-Member -NotePropertyName fixture -NotePropertyValue (Split-Path -Leaf $fixturePath)
    $result | ConvertTo-Json | Tee-Object -FilePath $reportPath
} finally {
    Pop-Location
    if (Test-Path -LiteralPath $stdout) { Remove-Item -LiteralPath $stdout }
}
