$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$outPath = Join-Path $workspace 'qa/logs/rfe-uat-fix3/fix3-packaged-verify.json'
New-Item -ItemType Directory -Force (Split-Path -Parent $outPath) | Out-Null

$tauriFix3Exe = Join-Path $workspace 'qa/packaged/nrc14-tauri-uat-fix3/NOT NRC-14 Tauri UAT FIX3 Experimental.exe'
if (-not (Test-Path -LiteralPath $tauriFix3Exe)) { throw "Missing $tauriFix3Exe" }

$fix2Db = Join-Path $env:LOCALAPPDATA 'com.losslessplayer.nrc14.tauri.fix2\fix2-library.db'
$fix2HashBefore = if (Test-Path -LiteralPath $fix2Db) { (Get-FileHash $fix2Db -Algorithm SHA256).Hash } else { $null }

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

$proc = Start-Process -FilePath $tauriFix3Exe -PassThru
Start-Sleep -Seconds 8
$sample8s = Get-AttributableTauriTree $proc.Id 'com.losslessplayer.nrc14.tauri.fix3'
Start-Sleep -Seconds 10
$sample18s = Get-AttributableTauriTree $proc.Id 'com.losslessplayer.nrc14.tauri.fix3'

$fix3Db = Join-Path $env:LOCALAPPDATA 'com.losslessplayer.nrc14.tauri.fix3\fix3-library.db'
$fix3DbExists = Test-Path -LiteralPath $fix3Db
$fix2HashAfter = if (Test-Path -LiteralPath $fix2Db) { (Get-FileHash $fix2Db -Algorithm SHA256).Hash } else { $null }

$closedGracefully = $false
$proc.Refresh()
if ($proc.MainWindowHandle -ne 0) {
    [void]$proc.CloseMainWindow()
    $closedGracefully = $proc.WaitForExit(6000)
}
if (-not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 2
$residual = @(Get-CimInstance Win32_Process | Where-Object {
    ($_.Name -eq 'NOT NRC-14 Tauri UAT FIX3 Experimental.exe') -or
    ($_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine -and $_.CommandLine -like '*com.losslessplayer.nrc14.tauri.fix3*')
})

$report = [ordered]@{
    benchmark = 'NRC-14-RFE-UAT-FIX3-Tauri'
    timestamp = (Get-Date).ToString('o')
    exeBytes = [int64](Get-Item -LiteralPath $tauriFix3Exe).Length
    fix3DbPath = $fix3Db
    fix3DbCreated = $fix3DbExists
    fix2DbPreserved = ($fix2HashBefore -eq $fix2HashAfter)
    sampleAfter8s = $sample8s
    sampleAfter18s = $sample18s
    cpuDelta10sSec = [Math]::Round($sample18s.cpuSec - $sample8s.cpuSec, 3)
    shutdown = [ordered]@{
        closedGracefully = $closedGracefully
        residualCount = $residual.Count
        residualNames = @($residual | ForEach-Object { $_.Name })
    }
}

$report | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $outPath -Encoding UTF8
Write-Output ($report | ConvertTo-Json -Depth 6)
