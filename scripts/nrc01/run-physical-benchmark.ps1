param(
  [Parameter(Mandatory)][string]$Exe,
  [string]$OutputDirectory = 'nrc011-evidence',
  [ValidateRange(1, 30)][int]$Boots = 5,
  [ValidateRange(5, 3600)][int]$Seconds = 300,
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$')][string]$Scenario = 'idle',
  [ValidateSet('Uncontrolled', 'RebootColdFirst')][string]$CacheState = 'Uncontrolled',
  [ValidateSet('Offline', 'Ethernet', 'WiFi', 'Other', 'Unrecorded')][string]$Network = 'Unrecorded'
)
$ErrorActionPreference = 'Stop'
$expectedExe = 'F8F163729FE43D481D86EBBF5759DD80B31C21102854DCEBCCF0EDC6A1B27B67'
$expectedAsar = 'DF2060F2A9604634277BAA9D38C88769BECEE96155B19A7E0EB18A59911AD8F9'
$exePath = (Resolve-Path -LiteralPath $Exe).Path
$asarPath = Join-Path (Split-Path $exePath -Parent) 'resources/app.asar'
$exeHash = (Get-FileHash -LiteralPath $exePath).Hash
$asarHash = (Get-FileHash -LiteralPath $asarPath).Hash
if ($exeHash -ne $expectedExe -or $asarHash -ne $expectedAsar) {
  throw 'Stable fingerprint mismatch. Select the NỐT.exe inside the verified unpacked Windows v1.0.0 package.'
}

$outputPath = Join-Path $OutputDirectory ("$(Get-Date -Format 'yyyyMMdd-HHmmss-fff')-$Scenario")
[void](New-Item -ItemType Directory -Path $outputPath)
function Write-RunJson($Data, [string]$Name) {
  $Data | ConvertTo-Json -Depth 9 | Set-Content -LiteralPath (Join-Path $outputPath $Name) -Encoding UTF8
}

function Get-Median($Values) {
  $sorted = @($Values | Sort-Object)
  $middle = [int][math]::Floor($sorted.Count / 2)
  if ($sorted.Count % 2) { return $sorted[$middle] }
  ($sorted[$middle - 1] + $sorted[$middle]) / 2
}

function Get-RunSummary($Capture) {
  $samples = @($Capture.idleSamples)
  $processCounts = @($samples | ForEach-Object { $_.processes.Count })
  $privateBytes = @($samples | ForEach-Object { ($_.processes | Measure-Object -Property privateBytes -Sum).Sum })
  $processTypes = @($samples | ForEach-Object { $_.processes } | Select-Object -ExpandProperty role -Unique)
  $workingSet = foreach ($role in $processTypes) {
    $matching = @($samples | ForEach-Object { $_.processes } | Where-Object role -EQ $role)
    [pscustomobject]@{
      role = $role
      processSamples = $matching.Count
      medianMiBPerProcess = [math]::Round((Get-Median ($matching | Select-Object -ExpandProperty workingSetBytes)) / 1MB, 3)
    }
  }
  $cpuTime = 0.0
  $cpuWallSeconds = 0.0
  $validIntervals = 0
  for ($i = 1; $i -lt $samples.Count; $i++) {
    $before = $samples[$i - 1]
    $after = $samples[$i]
    $firstKeys = ($before.processes | ForEach-Object { "$($_.id)/$($_.startedAtUtc)" } | Sort-Object) -join ','
    $lastKeys = ($after.processes | ForEach-Object { "$($_.id)/$($_.startedAtUtc)" } | Sort-Object) -join ','
    $elapsed = $after.elapsedSeconds - $before.elapsedSeconds
    if ($firstKeys -ne $lastKeys -or $elapsed -gt 12) { continue }
    $cpuTime += ($after.processes | Measure-Object cpu100ns -Sum).Sum - ($before.processes | Measure-Object cpu100ns -Sum).Sum
    $cpuWallSeconds += $elapsed
    $validIntervals++
  }
  $cpuPercent = $null
  if ($cpuWallSeconds -gt 0) {
    $cpuPercent = [math]::Round(100 * $cpuTime / (1e7 * $cpuWallSeconds * $Capture.logicalCpus), 5)
  }
  [ordered]@{
    scenario = $Scenario
    samples = $samples.Count
    durationSeconds = [math]::Round($samples[-1].elapsedSeconds - $samples[0].elapsedSeconds, 3)
    startupSamplesMs = @($Capture.visibleWindowStartupMs)
    startupMedianMs = Get-Median $Capture.visibleWindowStartupMs
    processCountMedian = Get-Median $processCounts
    privateMedianMiB = [math]::Round((Get-Median $privateBytes) / 1MB, 3)
    privatePeakMiB = [math]::Round(($privateBytes | Measure-Object -Maximum).Maximum / 1MB, 3)
    privateChangeMiB = [math]::Round(($privateBytes[-1] - $privateBytes[0]) / 1MB, 3)
    workingSetByRole = @($workingSet)
    processTreeNormalizedCpuPercent = $cpuPercent
    cpuCoveredSeconds = [math]::Round($cpuWallSeconds, 3)
    cpuIntervalsUsed = $validIntervals
    cpuIntervalsOmitted = $samples.Count - 1 - $validIntervals
    otherAppProcessesAtStart = $Capture.otherAppProcessesAtStart
    gracefulMainExitMs = @($Capture.gracefulMainExitMs)
    minimizeRestore = $Capture.minimizeRestore
  }
}

$os = Get-CimInstance Win32_OperatingSystem
$computer = Get-CimInstance Win32_ComputerSystem
$powerSource = 'Unavailable'
try {
  Add-Type -AssemblyName System.Windows.Forms
  $powerSource = [Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus.ToString()
} catch {
  Write-Host 'Power source is not available from Windows Forms.'
}
$revision = $null
if ((Test-Path -LiteralPath (Join-Path $PSScriptRoot '../../.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) {
  $revision = & git -C $PSScriptRoot rev-parse HEAD 2>$null
  if ($LASTEXITCODE -ne 0) { $revision = $null }
}
$wpr = Get-Command wpr.exe -ErrorAction SilentlyContinue
$wprVersion = if ($wpr) { $wpr.Version.ToString() }
$environment = [ordered]@{
  capturedUtc = [datetime]::UtcNow.ToString('o')
  scenario = $Scenario
  windows = $os | Select-Object Caption, Version, BuildNumber
  cpu = @(Get-CimInstance Win32_Processor | Select-Object Name, NumberOfCores, NumberOfLogicalProcessors)
  ramBytes = $computer.TotalPhysicalMemory
  display = @(Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, CurrentHorizontalResolution, CurrentVerticalResolution, CurrentRefreshRate)
  disks = @(Get-PhysicalDisk -ErrorAction SilentlyContinue | Select-Object MediaType, BusType, Size)
  installedAudioModels = @(Get-CimInstance Win32_SoundDevice | Select-Object -ExpandProperty ProductName)
  activePowerPlan = [regex]::Match((powercfg /getactivescheme | Out-String), '[a-f0-9-]{36}').Value
  powerSource = $powerSource
  networkOperatorReported = $Network
  cacheStateOperatorReported = $CacheState
  measuredBuild = @{ product = 'NỐT Windows v1.0.0'; electron = '45.4.1'; sourceBaseline = 'ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba'; exeSha256 = $exeHash; asarSha256 = $asarHash }
  runnerGitHeadIfAvailable = $revision
  tools = @{ powershell = $PSVersionTable.PSVersion.ToString(); wpr = $wprVersion }
}
Write-RunJson $environment 'environment.json'

$phase = 'capture'
try {
  $parameters = @{ Exe = $exePath; Output = (Join-Path $outputPath 'process-samples.json'); Boots = $Boots; IdleSeconds = $Seconds }
  if ($Scenario -ne 'idle') { $parameters.InteractiveScenario = $Scenario; $parameters.Boots = 1 }
  & (Join-Path $PSScriptRoot 'measure-packaged-idle.ps1') @parameters
  $phase = 'report'
  $capture = Get-Content -Encoding UTF8 -Raw -LiteralPath $parameters.Output | ConvertFrom-Json
  $summary = Get-RunSummary $capture
  Write-RunJson $summary 'summary.json'
  @"
# NRC-01.1 $Scenario

- Sampled: $($summary.durationSeconds) s, $($summary.samples) samples.
- Startup, launch to visible window: $($summary.startupSamplesMs -join ', ') ms.
- Private bytes median / peak: $($summary.privateMedianMiB) / $($summary.privatePeakMiB) MiB.
- Process-tree CPU (normalized to all logical CPUs): $($summary.processTreeNormalizedCpuPercent)% over $($summary.cpuCoveredSeconds) s, $($summary.cpuIntervalsOmitted) intervals omitted.
- Concurrent NỐT processes at preflight: $($summary.otherAppProcessesAtStart).
- See environment.json, process-samples.json and summary.json for machine-readable evidence.
"@ | Set-Content -LiteralPath (Join-Path $outputPath 'summary.md') -Encoding UTF8

  Write-Host "Evidence saved to $outputPath"
} catch {
  Write-RunJson @{ phase = $phase; errorType = $_.Exception.GetType().Name } 'error.json'
  throw
}
