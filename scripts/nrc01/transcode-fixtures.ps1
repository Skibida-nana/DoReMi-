# NRC-01: produce FLAC and ALAC benchmark fixtures from the generated WAV files
# using the documented Windows.Media.Transcoding API (Media Foundation FLAC/ALAC encoders,
# available on Windows 10 1607+). No third-party binaries; nothing is installed.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/nrc01/transcode-fixtures.ps1 -Dir <fixtureDir>
param([Parameter(Mandatory = $true)][string]$Dir)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
$asTaskProgress = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1' })[0]
function Await($op, [Type]$resultType) {
  $task = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result
}

$jobs = @(
  @{ src = 'wav-16-44100.wav'; dst = 'flac-16-44100.flac'; kind = 'flac'; bits = 16; rate = 44100 },
  @{ src = 'wav-24-96000.wav'; dst = 'flac-24-96000.flac'; kind = 'flac'; bits = 24; rate = 96000 },
  @{ src = 'wav-24-192000.wav'; dst = 'flac-24-192000.flac'; kind = 'flac'; bits = 24; rate = 192000 },
  @{ src = 'wav-16-44100.wav'; dst = 'alac-16-44100.m4a'; kind = 'alac'; bits = 16; rate = 44100 },
  @{ src = 'wav-24-96000.wav'; dst = 'alac-24-96000.m4a'; kind = 'alac'; bits = 24; rate = 96000 }
)
$folder = Await ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync((Resolve-Path $Dir).Path)) ([Windows.Storage.StorageFolder])
$results = @()
foreach ($j in $jobs) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  try {
    $in = Await ($folder.GetFileAsync($j.src)) ([Windows.Storage.StorageFile])
    $out = Await ($folder.CreateFileAsync($j.dst, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
    if ($j.kind -eq 'flac') { $profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateFlac([Windows.Media.MediaProperties.AudioEncodingQuality]::High) }
    else { $profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateAlac([Windows.Media.MediaProperties.AudioEncodingQuality]::High) }
    $profile.Audio.SampleRate = [uint32]$j.rate
    $profile.Audio.BitsPerSample = [uint32]$j.bits
    $profile.Audio.ChannelCount = 2
    $tc = New-Object Windows.Media.Transcoding.MediaTranscoder
    $prep = Await ($tc.PrepareFileTranscodeAsync($in, $out, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
    if (-not $prep.CanTranscode) { throw "CanTranscode=false reason=$($prep.FailureReason)" }
    $t = $asTaskProgress.MakeGenericMethod([double]).Invoke($null, @($prep.TranscodeAsync())); $t.Wait(-1) | Out-Null
    $len = (Get-Item (Join-Path $Dir $j.dst)).Length
    $results += [pscustomobject]@{ file = $j.dst; ok = $true; bytes = $len; ms = $sw.ElapsedMilliseconds }
  } catch {
    $results += [pscustomobject]@{ file = $j.dst; ok = $false; error = $_.Exception.Message; ms = $sw.ElapsedMilliseconds }
  }
}
$results | ConvertTo-Json -Depth 3
