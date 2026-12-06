param(
  [Parameter(Mandatory)][string]$Exe,
  [Parameter(Mandatory)][string]$Output,
  [ValidateRange(1, 30)][int]$Boots = 5,
  [ValidateRange(5, 3600)][int]$IdleSeconds = 300,
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$')][string]$InteractiveScenario,
  [switch]$NativeCore
)
$ErrorActionPreference = 'Stop'
$exePath = (Resolve-Path -LiteralPath $Exe).Path
$otherAppProcesses = @(Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exePath)) -ErrorAction SilentlyContinue).Count

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class NrcWindow {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int command);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
}
"@

$logicalCpus = (Get-CimInstance Win32_ComputerSystem).NumberOfLogicalProcessors
$exeName = [IO.Path]::GetFileName($exePath).Replace("'", "''")

function Get-TreeSample([int]$RootId) {
  $all = @(Get-CimInstance Win32_Process -Filter "Name = '$exeName'")
  $ids = @($RootId)
  do {
    $count = $ids.Count
    $ids += @($all | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids } | ForEach-Object ProcessId)
  } while ($ids.Count -gt $count)
  $rows = foreach ($entry in $all | Where-Object ProcessId -In $ids) {
    $process = Get-Process -Id $entry.ProcessId -ErrorAction SilentlyContinue
    if (!$process) { continue }
    $role = 'main'
    if ($entry.ProcessId -ne $RootId) {
      $role = 'other'
      if ($entry.CommandLine -match '--type=([\w-]+)') { $role = $Matches[1] }
    }
    [pscustomobject]@{
      id = $entry.ProcessId
      startedAtUtc = $entry.CreationDate.ToUniversalTime().ToString('o')
      role = $role
      cpu100ns = [double]$entry.KernelModeTime + [double]$entry.UserModeTime
      workingSetBytes = $process.WorkingSet64
      privateBytes = $process.PrivateMemorySize64
      readTransferBytes = [double]$entry.ReadTransferCount
      writeTransferBytes = [double]$entry.WriteTransferCount
    }
  }
  @($rows)
}

function Wait-Window([Diagnostics.Process]$Process) {
  $deadline = [Diagnostics.Stopwatch]::StartNew()
  do {
    $Process.Refresh()
    if ($Process.HasExited) { throw "The diagnostic process exited with code $($Process.ExitCode) before opening a window." }
    if ($Process.MainWindowHandle -ne [IntPtr]::Zero) { return $Process.MainWindowHandle }
    Start-Sleep -Milliseconds 50
  } while ($deadline.Elapsed.TotalSeconds -lt 20)
  throw 'Timed out waiting for a visible main window.'
}

function Wait-WindowState([IntPtr]$Window, [bool]$Minimized) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  do {
    if ([NrcWindow]::IsIconic($Window) -eq $Minimized) { return $clock.ElapsedMilliseconds }
    Start-Sleep -Milliseconds 25
  } while ($clock.Elapsed.TotalSeconds -lt 5)
  throw 'Timed out waiting for the requested window state.'
}

$startup = @()
$idleSamples = @()
$shutdown = @()
$windowState = $null
$launchArguments = @('--diagnostic-profile')
if ($NativeCore) { $launchArguments += '--nrc02-native-core' }
for ($i = 0; $i -lt $Boots; $i++) {
  $temporaryRoot = Join-Path ([IO.Path]::GetTempPath()) ('not-nrc01-' + [guid]::NewGuid())
  [void](New-Item -ItemType Directory -Path $temporaryRoot)
  $previousTemp = $env:TEMP
  $previousTmp = $env:TMP
  $previousRunAsNode = $env:ELECTRON_RUN_AS_NODE
  $previousSmoke = $env:DOREMI_SMOKE_TEST
  $appProcess = $null
  $clock = [Diagnostics.Stopwatch]::StartNew()
  try {
    try {
      $env:TEMP = $temporaryRoot
      $env:TMP = $temporaryRoot
      $env:ELECTRON_RUN_AS_NODE = $null
      $env:DOREMI_SMOKE_TEST = $null
      $appProcess = Start-Process -FilePath $exePath -ArgumentList $launchArguments -PassThru
    } finally {
      $env:TEMP = $previousTemp
      $env:TMP = $previousTmp
      $env:ELECTRON_RUN_AS_NODE = $previousRunAsNode
      $env:DOREMI_SMOKE_TEST = $previousSmoke
    }
    $window = Wait-Window $appProcess
    $startup += $clock.ElapsedMilliseconds
    if ($i -eq $Boots - 1) {
      if ($InteractiveScenario) {
        [void](Read-Host "Prepare synthetic workload '$InteractiveScenario' in the diagnostic window, then press Enter to sample for $IdleSeconds seconds")
        Write-Host "Sampling '$InteractiveScenario'. Export any app diagnostics before the capture ends."
      }
      Start-Sleep -Seconds 5
      $measure = [Diagnostics.Stopwatch]::StartNew()
      do {
        $elapsed = $measure.Elapsed.TotalSeconds
        $processes = @(Get-TreeSample $appProcess.Id)
        if ($appProcess.Id -notin $processes.id) { throw 'The diagnostic process exited during measurement.' }
        $idleSamples += [pscustomobject]@{ elapsedSeconds = $elapsed; processes = $processes }
        if ($elapsed -lt $IdleSeconds) { Start-Sleep -Seconds 5 }
      } while ($elapsed -lt $IdleSeconds)
      if (!$InteractiveScenario) {
        [void][NrcWindow]::ShowWindowAsync($window, 6)
        $minimizeMs = Wait-WindowState $window $true
        Start-Sleep -Seconds 2
        [void][NrcWindow]::ShowWindowAsync($window, 9)
        $restoreMs = Wait-WindowState $window $false
        $windowState = [pscustomobject]@{ minimizeObservationMs = $minimizeMs; restoreObservationMs = $restoreMs }
      } elseif ([NrcWindow]::IsIconic($window)) {
        [void][NrcWindow]::ShowWindowAsync($window, 9)
        [void](Wait-WindowState $window $false)
      }
    }
    $closeClock = [Diagnostics.Stopwatch]::StartNew()
    if (!$appProcess.CloseMainWindow() -or !$appProcess.WaitForExit(15000)) { throw 'Graceful close did not finish within 15 seconds.' }
    if ($appProcess.ExitCode -ne 0) { throw "The diagnostic process exited with code $($appProcess.ExitCode)." }
    $shutdown += $closeClock.ElapsedMilliseconds
  } finally {
    if ($appProcess) {
      if (!$appProcess.HasExited) { $appProcess.Kill(); [void]$appProcess.WaitForExit(5000) }
      $appProcess.Dispose()
    }
    $resolvedRoot = (Resolve-Path -LiteralPath $temporaryRoot).Path
    if ($resolvedRoot -eq $temporaryRoot -and
        [IO.Path]::GetDirectoryName($resolvedRoot) -eq [IO.Path]::GetTempPath().TrimEnd('\')) {
      Remove-Item -LiteralPath $resolvedRoot -Recurse -Force
    }
  }
}

[pscustomobject]@{
  buildHashSha256 = (Get-FileHash -LiteralPath $exePath).Hash
  logicalCpus = $logicalCpus
  otherAppProcessesAtStart = $otherAppProcesses
  nativeCoreRequested = $NativeCore.IsPresent
  interactiveScenario = $InteractiveScenario
  visibleWindowStartupMs = $startup
  idleSamples = $idleSamples
  minimizeRestore = $windowState
  gracefulMainExitMs = $shutdown
} | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $Output -Encoding UTF8
