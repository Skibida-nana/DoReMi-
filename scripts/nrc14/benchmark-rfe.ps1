$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$outPath = Join-Path $workspace 'qa/logs/rfe/rfe-benchmark.json'
New-Item -ItemType Directory -Force (Split-Path -Parent $outPath) | Out-Null

$electronExe = Join-Path $workspace 'qa/packaged/nrc12/win-unpacked/NOT NRC-12 ISDE Experimental.exe'
$tauriExe = Join-Path $workspace 'qa/packaged/nrc14-tauri/NOT NRC-14 Tauri Experimental.exe'

if (-not (Test-Path -LiteralPath $electronExe)) { throw "Missing Electron ref: $electronExe" }
if (-not (Test-Path -LiteralPath $tauriExe)) { throw "Missing Tauri PoC: $tauriExe" }

function Get-ChildTreePids([int]$rootPid) {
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
    return ,$set
}

function Sample-ProcessTree([int]$rootPid, [string]$extraWebViewUserData) {
    $pids = Get-ChildTreePids $rootPid
    if ($extraWebViewUserData) {
        $wv = Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" | Where-Object {
            $_.CommandLine -and $_.CommandLine -like "*$extraWebViewUserData*"
        }
        foreach ($w in $wv) { [void]$pids.Add([int]$w.ProcessId) }
    }
    $procs = Get-Process | Where-Object { $pids.Contains($_.Id) }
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

function Sample-ElectronByName([int]$rootPid) {
    $pids = Get-ChildTreePids $rootPid
    $extra = Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'NOT NRC-12*' }
    foreach ($x in $extra) { [void]$pids.Add([int]$x.ProcessId) }
    $procs = Get-Process | Where-Object { $pids.Contains($_.Id) }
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
$tempElectronProfile = Join-Path $env:TEMP ("doremi-rfe-electron-" + [guid]::NewGuid().ToString('N'))
$tempTauriWebView = Join-Path $env:LOCALAPPDATA 'com.losslessplayer.nrc14.tauri'
New-Item -ItemType Directory -Force $tempElectronProfile | Out-Null

$results = [ordered]@{
    benchmark = 'NRC-14-RFE-Electron-vs-Tauri'
    timestamp = (Get-Date).ToString('o')
    hardware = @{
        os = (Get-CimInstance Win32_OperatingSystem).Caption
        cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1 -ExpandProperty Name)
        totalRamGiB = [Math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 2)
    }
    diskFootprint = @{
        electronWinUnpackedBytes = [int64](Get-ChildItem (Split-Path -Parent $electronExe) -Recurse -File | Measure-Object Length -Sum).Sum
        tauriSingleExeBytes = [int64](Get-Item -LiteralPath $tauriExe).Length
        note = 'Tauri single exe excludes shared system WebView2 Runtime (already installed on Windows 11).'
    }
}

try {
    # 1) Electron Reference (10s settle + 10s idle)
    $t0 = [System.Diagnostics.Stopwatch]::StartNew()
    $eProc = Start-Process -FilePath $electronExe -ArgumentList @('--diagnostic-profile', '--nrc12-isde') -PassThru
    Start-Sleep -Seconds 8
    $eSample1 = Sample-ElectronByName $eProc.Id
    Start-Sleep -Seconds 10
    $eSample2 = Sample-ElectronByName $eProc.Id
    $t0.Stop()
    Get-Process | Where-Object { $_.ProcessName -like 'NOT NRC-12*' } | Stop-Process -Force -ErrorAction SilentlyContinue

    $results.electron = [ordered]@{
        sampleAfter8s = $eSample1
        sampleAfter18s = $eSample2
        cpuDelta10sSec = [Math]::Round($eSample2.cpuSec - $eSample1.cpuSec, 3)
    }

    # 2) Tauri PoC (8s settle + 10s idle)
    $tProc = Start-Process -FilePath $tauriExe -PassThru
    Start-Sleep -Seconds 8
    $tSample1 = Sample-ProcessTree $tProc.Id 'com.losslessplayer.nrc14.tauri'
    Start-Sleep -Seconds 10
    $tSample2 = Sample-ProcessTree $tProc.Id 'com.losslessplayer.nrc14.tauri'
    Stop-Process -Id $tProc.Id -Force -ErrorAction SilentlyContinue
    Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine -like '*com.losslessplayer.nrc14.tauri*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

    $results.tauri = [ordered]@{
        sampleAfter8s = $tSample1
        sampleAfter18s = $tSample2
        cpuDelta10sSec = [Math]::Round($tSample2.cpuSec - $tSample1.cpuSec, 3)
    }
} finally {
    Remove-Item -LiteralPath $tempElectronProfile -Recurse -Force -ErrorAction SilentlyContinue
}

$results | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $outPath -Encoding utf8
Write-Output "Wrote RFE benchmark to $outPath"
