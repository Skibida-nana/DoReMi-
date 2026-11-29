<#
.SYNOPSIS
    Safe, token-optimized read-only cross-review wrapper for OpenAI Codex CLI in DoReMi.

.DESCRIPTION
    Enforces:
    - Strict Codex sandbox: -s read-only --ephemeral (never bypasses sandbox/approvals)
    - Hard round cap: 1..2 (orchestrator tracks total rounds per task)
    - UTF-8 encoding and non-TTY stdin pipe handling on Windows PowerShell 5.1+
    - Unified case-insensitive sensitive-path filtering + symlink/junction containment checks
    - Explicit exit-code checks for git and codex (safe against PowerShell 5.1 NativeCommandError on stderr)
    - Strict JSON payload validation matching review-schema.json (types, case-sensitive enums, no extra keys)
    - Strict -NoTelemetry no-write mode (rejects -OutputFile), constrained qa/logs/ output, finally cleanup
#>
[CmdletBinding()]
param(
    [ValidateSet('light', 'standard', 'deep')]
    [string]$Tier = 'standard',

    [ValidateSet('uncommitted', 'base', 'files')]
    [string]$Mode = 'uncommitted',

    [string]$BaseBranch = 'main',

    [string[]]$Files = @(),

    [ValidateRange(1, 2)]
    [int]$Round = 1,

    [string]$TaskId = 'AD-HOC',

    [string]$Goal = 'Review changes against DoReMi AGENTS.md rules, Priority P0-P6, Protected Areas, security boundaries, and regression constraints.',

    [string]$Context = '',

    [string]$Model = '',

    [string]$OutputFile = '',

    [switch]$NoTelemetry,

    [int]$MaxDiffChars = 24000
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Enforce UTF-8 for Vietnamese text in Windows PowerShell 5.1+
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

if ($NoTelemetry -and -not [string]::IsNullOrWhiteSpace($OutputFile)) {
    throw "Cannot combine -NoTelemetry with -OutputFile (no-write mode forbids file writes)."
}

$RepoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$RepoRootNormalized = $RepoRoot.TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
$SchemaPath = Join-Path $PSScriptRoot 'review-schema.json'
$UsageLogDir = Join-Path $RepoRoot 'qa\logs'
$UsageLogPath = Join-Path $UsageLogDir 'codex-usage.jsonl'

if (-not (Test-Path -LiteralPath $SchemaPath)) {
    throw "Review schema not found: $SchemaPath"
}

function Test-IsSensitivePath {
    param([string]$RelativeOrFullPath)
    $norm = ($RelativeOrFullPath -replace '\\', '/').Trim()
    if ($norm -imatch '(^|/)\.env($|\.)') { return $true }
    if ($norm -imatch '\.(pem|key|pfx|p12|crt|cer|secret)$') { return $true }
    if ($norm -imatch '(^|/)(secrets?|credentials?)(\.|/|$)') { return $true }
    return $false
}

function Assert-NoSymlinkEscape {
    param(
        [string]$FullPath,
        [string]$RootNormalized
    )
    $current = $FullPath.TrimEnd('\', '/')
    while (-not [string]::IsNullOrWhiteSpace($current) -and
           $current.Length -ge $RootNormalized.TrimEnd('\', '/').Length) {
        if (Test-Path -LiteralPath $current) {
            $item = Get-Item -LiteralPath $current -Force
            if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
                throw "Refusing symlink/junction path: $FullPath"
            }
        }
        $parent = Split-Path -Parent $current
        if ($parent -eq $current) { break }
        $current = $parent
    }
}

function Resolve-RepoRelativePath {
    param([string]$InputPath)
    if ([string]::IsNullOrWhiteSpace($InputPath)) {
        throw "Empty file path is not allowed."
    }
    $candidate = if ([System.IO.Path]::IsPathRooted($InputPath)) {
        [System.IO.Path]::GetFullPath($InputPath)
    }
    else {
        [System.IO.Path]::GetFullPath((Join-Path $RepoRoot $InputPath))
    }
    if (-not $candidate.StartsWith($RepoRootNormalized, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing path outside repository root: $InputPath"
    }
    Assert-NoSymlinkEscape -FullPath $candidate -RootNormalized $RepoRootNormalized
    $rel = $candidate.Substring($RepoRootNormalized.Length) -replace '\\', '/'
    if (Test-IsSensitivePath -RelativeOrFullPath $rel) {
        throw "Refusing to include sensitive/secret file in Codex review scope: $rel"
    }
    return $rel
}

function Invoke-GitChecked {
    param([string[]]$GitArgs)
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & git @GitArgs 2>&1
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevPref
    }
    if ($code -ne 0) {
        $msg = ($output | Out-String).Trim()
        throw "git $($GitArgs -join ' ') failed with exit code ${code}: $msg"
    }
    return $output
}

function Get-SafeChangedPaths {
    param([string[]]$NameStatusArgs)
    $lines = @(Invoke-GitChecked -GitArgs $NameStatusArgs)
    $safe = New-Object System.Collections.Generic.List[string]
    foreach ($line in $lines) {
        $s = [string]$line
        if ([string]::IsNullOrWhiteSpace($s)) { continue }
        $parts = $s -split "`t"
        if ($parts.Count -lt 2) { continue }
        $pathCandidates = $parts[1..($parts.Count - 1)]
        $hasSensitive = $false
        foreach ($p in $pathCandidates) {
            if (Test-IsSensitivePath -RelativeOrFullPath $p) {
                $hasSensitive = $true
                break
            }
        }
        if (-not $hasSensitive) {
            $targetPath = $pathCandidates[$pathCandidates.Count - 1]
            if (-not $safe.Contains($targetPath)) {
                $safe.Add($targetPath)
            }
        }
    }
    return @($safe.ToArray())
}

function Test-IsJsonStringArray {
    param($Value)
    if ($null -eq $Value) { return $false }
    if ($Value -is [string] -or $Value -is [ValueType] -or $Value -is [pscustomobject]) { return $false }
    if (-not ($Value -is [System.Collections.IEnumerable])) { return $false }
    foreach ($item in $Value) {
        if (-not ($item -is [string])) { return $false }
    }
    return $true
}

function Test-ReviewPayloadValid {
    param($Parsed)
    if ($null -eq $Parsed -or -not ($Parsed -is [pscustomobject])) { return $false }
    $requiredKeys = @(
        'verdict', 'summary', 'protected_areas_touched',
        'blockers', 'warnings', 'test_gaps', 'suggested_memory_updates'
    )
    $actualKeys = @($Parsed.PSObject.Properties | ForEach-Object { $_.Name })
    if ($actualKeys.Count -ne $requiredKeys.Count) { return $false }
    foreach ($k in $requiredKeys) {
        if ($k -cnotin $actualKeys) { return $false }
    }
    if (-not ($Parsed.verdict -is [string]) -or ($Parsed.verdict -cnotin @('PASS', 'NEEDS_FIX', 'BLOCKED'))) {
        return $false
    }
    if (-not ($Parsed.summary -is [string])) { return $false }
    foreach ($arrKey in @('protected_areas_touched', 'warnings', 'test_gaps', 'suggested_memory_updates')) {
        if (-not (Test-IsJsonStringArray -Value $Parsed.$arrKey)) { return $false }
    }
    $blockersVal = $Parsed.blockers
    if ($null -eq $blockersVal -or $blockersVal -is [string] -or $blockersVal -is [ValueType] -or $blockersVal -is [pscustomobject]) {
        return $false
    }
    $blockerKeys = @('file', 'severity', 'issue', 'recommendation')
    foreach ($b in $blockersVal) {
        if ($null -eq $b -or -not ($b -is [pscustomobject])) { return $false }
        $bActual = @($b.PSObject.Properties | ForEach-Object { $_.Name })
        if ($bActual.Count -ne $blockerKeys.Count) { return $false }
        foreach ($bk in $blockerKeys) {
            if ($bk -cnotin $bActual -or -not ($b.$bk -is [string])) { return $false }
        }
        if ($b.severity -cnotin @('P0', 'P1', 'SECURITY', 'REGRESSION', 'DATA')) {
            return $false
        }
    }
    return $true
}

# Validate optional -OutputFile stays inside qa/logs/ without symlink/junction escape
$ResolvedOutputFile = ''
if (-not [string]::IsNullOrWhiteSpace($OutputFile)) {
    $UsageLogDirNormalized = [System.IO.Path]::GetFullPath($UsageLogDir).TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
    $candidateOut = if ([System.IO.Path]::IsPathRooted($OutputFile)) {
        [System.IO.Path]::GetFullPath($OutputFile)
    }
    else {
        [System.IO.Path]::GetFullPath((Join-Path $RepoRoot $OutputFile))
    }
    if (-not $candidateOut.StartsWith($UsageLogDirNormalized, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "OutputFile must be inside qa/logs/: $OutputFile"
    }
    Assert-NoSymlinkEscape -FullPath $candidateOut -RootNormalized $UsageLogDirNormalized
    $ResolvedOutputFile = $candidateOut
}

$ReasoningEffortMap = @{
    light    = 'low'
    standard = 'medium'
    deep     = 'high'
}
$ReasoningEffort = $ReasoningEffortMap[$Tier]

$tempLastMsg = $null
Push-Location $RepoRoot
try {
    $ScopeSection = ''
    if ($Mode -eq 'uncommitted') {
        $rawStatus = @(Invoke-GitChecked -GitArgs @('status', '--short'))
        $filteredStatus = @()
        foreach ($line in $rawStatus) {
            $s = [string]$line
            if ([string]::IsNullOrWhiteSpace($s)) { continue }
            $pathPart = if ($s.Length -gt 3) { $s.Substring(3).Trim() } else { $s.Trim() }
            $endpoints = $pathPart -split ' -> '
            $isSens = $false
            foreach ($ep in $endpoints) {
                if (Test-IsSensitivePath -RelativeOrFullPath $ep) { $isSens = $true; break }
            }
            if (-not $isSens) {
                $filteredStatus += $s
            }
        }
        $safePaths = @(Get-SafeChangedPaths -NameStatusArgs @('diff', 'HEAD', '--name-status'))
        $diffText = if ($safePaths.Count -gt 0) {
            ((Invoke-GitChecked -GitArgs (@('diff', 'HEAD', '--') + $safePaths)) | Out-String)
        }
        else {
            '(no non-sensitive diff against HEAD)'
        }
        if ($diffText.Length -gt $MaxDiffChars) {
            $diffText = $diffText.Substring(0, $MaxDiffChars) + "`n... [TRUNCATED at $MaxDiffChars chars; inspect specific changed files selectively if needed]"
        }
        $ScopeSection = @"
Mode: uncommitted changes (git diff HEAD)
Git status (sensitive paths excluded):
$($filteredStatus -join "`n")

Git diff:
$diffText
"@
    }
    elseif ($Mode -eq 'base') {
        $null = Invoke-GitChecked -GitArgs @('rev-parse', '--verify', $BaseBranch)
        $safePaths = @(Get-SafeChangedPaths -NameStatusArgs @('diff', '--name-status', "$BaseBranch...HEAD"))
        $statText = if ($safePaths.Count -gt 0) {
            ((Invoke-GitChecked -GitArgs (@('diff', '--stat', "$BaseBranch...HEAD", '--') + $safePaths)) | Out-String)
        }
        else {
            '(no non-sensitive changes)'
        }
        $diffText = if ($safePaths.Count -gt 0) {
            ((Invoke-GitChecked -GitArgs (@('diff', "$BaseBranch...HEAD", '--') + $safePaths)) | Out-String)
        }
        else {
            ''
        }
        if ($diffText.Length -gt $MaxDiffChars) {
            $diffText = $diffText.Substring(0, $MaxDiffChars) + "`n... [TRUNCATED at $MaxDiffChars chars; inspect specific changed files selectively if needed]"
        }
        $ScopeSection = @"
Mode: branch diff against $BaseBranch
Diff stat:
$statText

Git diff:
$diffText
"@
    }
    else {
        if ($Files.Count -eq 0) {
            throw "Mode 'files' requires at least one path in -Files."
        }
        $safeFiles = @()
        foreach ($f in $Files) {
            $safeFiles += (Resolve-RepoRelativePath -InputPath $f)
        }
        $ScopeSection = "Mode: targeted file review`nTarget files:`n" + (($safeFiles | ForEach-Object { "- $_" }) -join "`n")
    }

    $EssentialContext = if ([string]::IsNullOrWhiteSpace($Context)) {
        'Follow AGENTS.md (Priority P0-P6, Protected Areas, Security rules, Single-Writer .ai-context). Do not scan the whole repository; read only .ai-context/CURRENT_STATE.md or directly relevant files if needed.'
    }
    else {
        $Context
    }

    $Prompt = @"
You are performing a READ-ONLY cross-review for DoReMi (Round $Round of max 2, TaskId: $TaskId).

[1. Goal]
$Goal

[2. Essential Context]
$EssentialContext
- NEVER read .env or secret files.
- NEVER modify files (read-only sandbox).
- Do NOT scan the whole repository; focus on the diff/target files below and directly related callers/tests.
- Check: Priority P0-P6, Protected Areas, Security (shell:false, fs.realpath, IPC validation, Connect TLS/SPKI/Gateway), and regression risks.

[3. Scope / Diff]
$ScopeSection

[4. Expected Output]
Return ONLY valid JSON conforming to the provided output schema. Keep findings concrete, citing exact file paths.
"@

    $codexArgs = @(
        'exec',
        '-s', 'read-only',
        '--ephemeral',
        '--json',
        '--output-schema', $SchemaPath,
        '-c', "model_reasoning_effort=`"$ReasoningEffort`""
    )
    if (-not $NoTelemetry) {
        $tempLastMsg = [System.IO.Path]::GetTempFileName()
        $codexArgs += @('-o', $tempLastMsg)
    }
    if (-not [string]::IsNullOrWhiteSpace($Model)) {
        $codexArgs += @('-m', $Model)
    }
    $codexArgs += '-'

    $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $rawEvents = $Prompt | & codex @codexArgs 2>&1
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevPref
    }
    $stopwatch.Stop()

    # Parse JSONL telemetry and fallback last agent message from stdout events
    $inputTokens = $null
    $cachedInputTokens = $null
    $outputTokens = $null
    $totalTokens = $null
    $detectedModel = if ([string]::IsNullOrWhiteSpace($Model)) { 'default' } else { $Model }
    $lastAgentText = ''

    foreach ($line in $rawEvents) {
        $text = [string]$line
        if ([string]::IsNullOrWhiteSpace($text)) { continue }
        if ($text.TrimStart().StartsWith('{')) {
            try {
                $evt = $text | ConvertFrom-Json
                if ($evt.PSObject.Properties['usage'] -and $null -ne $evt.usage) {
                    if ($evt.usage.PSObject.Properties['input_tokens']) { $inputTokens = [int]$evt.usage.input_tokens }
                    if ($evt.usage.PSObject.Properties['cached_input_tokens']) { $cachedInputTokens = [int]$evt.usage.cached_input_tokens }
                    if ($evt.usage.PSObject.Properties['output_tokens']) { $outputTokens = [int]$evt.usage.output_tokens }
                    if ($null -ne $inputTokens -and $null -ne $outputTokens) {
                        $totalTokens = $inputTokens + $outputTokens
                    }
                }
                if ($evt.PSObject.Properties['model'] -and -not [string]::IsNullOrWhiteSpace([string]$evt.model)) {
                    $detectedModel = [string]$evt.model
                }
                if ($evt.PSObject.Properties['type'] -and [string]$evt.type -eq 'item.completed' -and
                    $evt.PSObject.Properties['item'] -and $null -ne $evt.item -and
                    $evt.item.PSObject.Properties['type'] -and [string]$evt.item.type -eq 'agent_message' -and
                    $evt.item.PSObject.Properties['text']) {
                    $lastAgentText = [string]$evt.item.text
                }
            }
            catch {
                # Ignore non-JSON diagnostic lines
            }
        }
    }

    $resultJson = ''
    if (-not [string]::IsNullOrWhiteSpace($tempLastMsg) -and (Test-Path -LiteralPath $tempLastMsg)) {
        $resultJson = [System.IO.File]::ReadAllText($tempLastMsg, [System.Text.Encoding]::UTF8).Trim()
    }
    elseif (-not [string]::IsNullOrWhiteSpace($lastAgentText)) {
        $resultJson = $lastAgentText.Trim()
    }

    $verdict = 'ERROR'
    $isValidPayload = $false
    if ($exitCode -eq 0 -and -not [string]::IsNullOrWhiteSpace($resultJson)) {
        try {
            $parsed = $resultJson | ConvertFrom-Json
            if (Test-ReviewPayloadValid -Parsed $parsed) {
                $isValidPayload = $true
                $verdict = [string]$parsed.verdict
            }
            else {
                $verdict = 'SCHEMA_INVALID'
            }
        }
        catch {
            $verdict = 'INVALID_JSON'
        }
    }

    if (-not $isValidPayload -and $exitCode -eq 0) {
        $exitCode = 2
    }

    if ($isValidPayload -and -not [string]::IsNullOrWhiteSpace($ResolvedOutputFile)) {
        $outDir = Split-Path -Parent $ResolvedOutputFile
        if (-not (Test-Path -LiteralPath $outDir)) {
            New-Item -ItemType Directory -Path $outDir -Force | Out-Null
        }
        [System.IO.File]::WriteAllText($ResolvedOutputFile, $resultJson, [System.Text.Encoding]::UTF8)
    }

    if (-not $NoTelemetry) {
        if (-not (Test-Path -LiteralPath $UsageLogDir)) {
            New-Item -ItemType Directory -Path $UsageLogDir -Force | Out-Null
        }
        $telemetry = [ordered]@{
            timestamp         = (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz')
            taskId            = $TaskId
            tier              = $Tier
            reasoningEffort   = $ReasoningEffort
            mode              = $Mode
            round             = $Round
            model             = $detectedModel
            exitCode          = $exitCode
            verdict           = $verdict
            durationMs        = [int]$stopwatch.ElapsedMilliseconds
            inputTokens       = $inputTokens
            cachedInputTokens = $cachedInputTokens
            outputTokens      = $outputTokens
            totalTokens       = $totalTokens
            quota             = 'unavailable'
        }
        $telemetryLine = ($telemetry | ConvertTo-Json -Compress)
        [System.IO.File]::AppendAllText($UsageLogPath, $telemetryLine + [Environment]::NewLine, [System.Text.Encoding]::UTF8)
    }

    Write-Host "=== Codex Read-Only Review Summary ==="
    Write-Host "TaskId: $TaskId | Tier: $Tier ($ReasoningEffort) | Round: $Round/2 | Verdict: $verdict | Duration: $([int]$stopwatch.ElapsedMilliseconds) ms"
    Write-Host "Tokens: total=$totalTokens (input=$inputTokens, cached=$cachedInputTokens, output=$outputTokens) | Quota: unavailable"
    if (-not $NoTelemetry) {
        Write-Host "Telemetry: $UsageLogPath"
    }
    Write-Host "=== Review JSON ==="
    if ($isValidPayload) {
        Write-Output $resultJson
    }
    else {
        Write-Error "Codex review failed (exitCode=$exitCode, verdict=$verdict)."
        $rawEvents | ForEach-Object { Write-Host $_ }
    }

    exit $exitCode
}
finally {
    if (-not [string]::IsNullOrWhiteSpace($tempLastMsg) -and (Test-Path -LiteralPath $tempLastMsg)) {
        Remove-Item -LiteralPath $tempLastMsg -Force -ErrorAction SilentlyContinue
    }
    Pop-Location
}
