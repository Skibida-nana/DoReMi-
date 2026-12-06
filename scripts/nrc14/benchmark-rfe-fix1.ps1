$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$outPath = Join-Path $workspace 'qa/logs/rfe-uat-fix1/fix1-benchmark.json'
New-Item -ItemType Directory -Force (Split-Path -Parent $outPath) | Out-Null

$tauriFix1Exe = Join-Path $workspace 'qa/packaged/nrc14-tauri-uat-fix1/NOT NRC-14 Tauri UAT FIX1 Experimental.exe'
if (-not (Test-Path -LiteralPath $tauriFix1Exe)) { throw "Missing $tauriFix1Exe" }

function Get-AttributableTauriTree([int]$rootPid, [string]$tag) {
    $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine
    $set = New-Object System.Collections.Generic.HashSet[int]
    [void]$set.Add($rootPid)
    $added = $true
    while ($added) {
        $added = $false
        foreach ($p in $all) {
            if ($set.Contains([int]$p.ParentProcessId) -and -not $set.Contains([int]$p.ProcessId)) {
                [void]$set.Add([int]$p.ProcessId)
                $added = $true
            }
        }
    }
    foreach ($p in $all) {
        if ($p.Name -eq 'msedgewebview2.exe' -and $p.CommandLine -and $p.CommandLine -like "*$tag*") {
            [void]$set.Add([int]$p.ProcessId)
        }
    }
    $procs = Get-Process | Where-Object { $set.Contains($_.Id) }
    $priv = ($procs | Measure-Object PrivateMemorySize64 -Sum).Sum
    $ws = ($procs | Measure-Object WorkingSet64 -Sum).Sum
    $cpu = ($procs | Measure-Object CPU -Sum).Sum
    $handles = ($procs | Measure-Object HandleCount -Sum).Sum
    $threads = ($procs | ForEach-Object { $_.Threads.Count } | Measure-Object -Sum).Sum
    return [ordered]@{
        processCount = $procs.Count
        privateBytes = [int64]$priv
        privateMiB = [Math]::Round($priv / 1MB, 2)
        workingSetBytes = [int64]$ws
        workingSetMiB = [Math]::Round($ws / 1MB, 2)
        cpuSec = [Math]::Round([double]$cpu, 3)
        handles = [int]$handles
        threads = [int]$threads
        names = @($procs | ForEach-Object { $_.ProcessName })
    }
}

$proc = Start-Process -FilePath $tauriFix1Exe -PassThru
Start-Sleep -Seconds 8
$sample8s = Get-AttributableTauriTree $proc.Id 'com.losslessplayer.nrc14.tauri.fix1'
Start-Sleep -Seconds 10
$sample18s = Get-AttributableTauriTree $proc.Id 'com.losslessplayer.nrc14.tauri.fix1'

$demoWav = Join-Path $env:LOCALAPPDATA 'com.losslessplayer.nrc14.tauri.fix1\fixtures\demo-440hz.wav'
$demoWavExists = Test-Path -LiteralPath $demoWav

# Graceful close via CloseMainWindow + bounded wait (up to 6s)
$closedGracefully = $false
if ($proc.MainWindowHandle -ne 0) {
    [void]$proc.CloseMainWindow()
    $closedGracefully = $proc.WaitForExit(6000)
}
if (-not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 2
$residual = @(Get-CimInstance Win32_Process | Where-Object {
    ($_.Name -eq 'NOT NRC-14 Tauri UAT FIX1 Experimental.exe') -or
    ($_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine -and $_.CommandLine -like '*com.losslessplayer.nrc14.tauri.fix1*')
})

$report = [ordered]@{
    benchmark = 'NRC-14-RFE-UAT-FIX1-Tauri'
    timestamp = (Get-Date).ToString('o')
    exeBytes = [int64](Get-Item -LiteralPath $tauriFix1Exe).Length
    demoWavSeeded = $demoWavExists
    sampleAfter8s = $sample8s
    sampleAfter18s = $sample18s
    cpuDelta10sSec = [Math]::Round($sample18s.cpuSec - $sample8s.cpuSec, 3)
    shutdown = [ordered]@{
        closedGracefully = $closedGracefully
        residualAttributableProcesses = $residual.Count
    }
}
$report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $outPath -Encoding utf8
Write-Output "Wrote FIX1 benchmark to $outPath"
