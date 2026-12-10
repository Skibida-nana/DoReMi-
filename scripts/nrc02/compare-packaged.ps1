param(
  [Parameter(Mandatory)][string]$StableExe,
  [Parameter(Mandatory)][string]$ExperimentalExe,
  [Parameter(Mandatory)][string]$OutputDirectory,
  [ValidateRange(2, 30)][int]$Boots = 8,
  [ValidateRange(5, 3600)][int]$IdleSeconds = 30
)

$ErrorActionPreference = 'Stop'
[void](New-Item -ItemType Directory -Force -Path $OutputDirectory)
$directory = (Resolve-Path -LiteralPath $OutputDirectory).Path
$sampler = Join-Path $PSScriptRoot '../nrc01/measure-packaged-idle.ps1'
$profiles = @(
  @{ Name = 'baseline'; Exe = $StableExe; Switches = @() },
  @{ Name = 'disabled'; Exe = $ExperimentalExe; Switches = @() },
  @{ Name = 'ready'; Exe = $ExperimentalExe; Switches = @('-NativeCore') }
)
$otherNotProcesses = @(Get-Process -Name 'N?T', 'NOT NRC-02 Experimental' -ErrorAction SilentlyContinue).Count
foreach ($profile in $profiles) {
  $file = Join-Path $directory "$($profile.Name).json"
  $switches = $profile.Switches
  powershell.exe -NoProfile -File $sampler -Exe $profile.Exe -Output $file -Boots $Boots -IdleSeconds $IdleSeconds @switches
  if ($LASTEXITCODE -ne 0) { throw "Sampler failed for $($profile.Name): $LASTEXITCODE" }
}

function Get-Median($Values) {
  $sorted = @($Values | Sort-Object)
  $middle = [int][math]::Floor($sorted.Count / 2)
  if ($sorted.Count % 2) { return $sorted[$middle] }
  ($sorted[$middle - 1] + $sorted[$middle]) / 2
}

$summary = foreach ($profile in $profiles) {
  $raw = Get-Content -LiteralPath (Join-Path $directory "$($profile.Name).json") -Raw -Encoding UTF8 | ConvertFrom-Json
  $first = $raw.idleSamples[0]
  $last = $raw.idleSamples[-1]
  $runSeconds = $last.elapsedSeconds - $first.elapsedSeconds
  $firstIds = @($first.processes.id | Sort-Object) -join ','
  $stableTree = @($raw.idleSamples | Where-Object { (@($_.processes.id | Sort-Object) -join ',') -ne $firstIds }).Count -eq 0
  $cpu = $null
  if ($stableTree) {
    $firstCpu = ($first.processes | Measure-Object -Property cpu100ns -Sum).Sum
    $lastCpu = ($last.processes | Measure-Object -Property cpu100ns -Sum).Sum
    $cpu = [math]::Round(($lastCpu - $firstCpu) / (100000 * $runSeconds * $raw.logicalCpus), 6)
  }
  $bytes = @($raw.idleSamples | ForEach-Object { ($_.processes | Measure-Object -Property privateBytes -Sum).Sum })
  [pscustomobject]@{
    profile = $profile.Name
    startupMs = $raw.visibleWindowStartupMs
    startupMedianMs = Get-Median $raw.visibleWindowStartupMs
    idleSeconds = [math]::Round($runSeconds, 3)
    idleSamples = $raw.idleSamples.Count
    processCountMedian = Get-Median @($raw.idleSamples | ForEach-Object { $_.processes.Count })
    privateMedianMiB = [math]::Round((Get-Median $bytes) / 1MB, 3)
    privatePeakMiB = [math]::Round(($bytes | Measure-Object -Maximum).Maximum / 1MB, 3)
    privateGrowthMiB = [math]::Round(($bytes[-1] - $bytes[0]) / 1MB, 3)
    applicationCpuNormalizedPercent = $cpu
    graceExitMs = $raw.gracefulMainExitMs
  }
}
[pscustomobject]@{ otherAppProcessesAtStart = $otherNotProcesses; profiles = @($summary) } |
  ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $directory 'comparison.json') -Encoding UTF8
