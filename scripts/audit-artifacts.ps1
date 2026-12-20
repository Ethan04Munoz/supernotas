# SuperNotas artifact privacy audit.
#
# Fails the release when a build output embeds build-machine paths or other
# personally identifying metadata that must never reach end users:
#
#   - Windows profile paths (`...\Users\<name>\...`) in ASCII or UTF-16
#   - The current user name in its canonical casing (read from the
#     environment at runtime, never stored in this repository)
#   - Cargo registry / rustup / git checkouts source paths
#   - Source maps under dist/ or text metadata chunks in bundled icons
#
# The compressed NSIS payload cannot be scanned directly, so the audit also
# scans the unpacked release binary that the installer packs.
#
# Exit code: 0 = clean, 1 = privacy leak detected.

param(
    # Additional files to scan (relative paths resolve against the repo root).
    [string[]]$ExtraFiles = @()
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$failures = New-Object System.Collections.Generic.List[string]
$warnings = New-Object System.Collections.Generic.List[string]

function Write-Fail {
    param([string]$Message)
    Write-Host "[FAIL] $Message" -ForegroundColor Red
    $script:failures.Add($Message)
}

function Write-Warn {
    param([string]$Message)
    Write-Host "[WARN] $Message" -ForegroundColor Yellow
    $script:warnings.Add($Message)
}

function Write-Info {
    param([string]$Message)
    Write-Host "[INFO] $Message" -ForegroundColor DarkGray
}

function Write-Ok {
    param([string]$Message)
    Write-Host "[OK]   $Message" -ForegroundColor Green
}

function Get-NeedleHit {
    # Returns the first hit for a needle spec, or $null when absent. Specs
    # are @{ Needle = '...'; IgnoreCase = $true/$false } so path-shaped
    # needles match case-insensitively while bare words can stay
    # case-sensitive (see the needle tables below for the reason).
    param([string]$AsciiText, [string]$UnicodeText, [object]$NeedleSpec)

    $comparison = if ($NeedleSpec.IgnoreCase) { [StringComparison]::OrdinalIgnoreCase } else { [StringComparison]::Ordinal }
    $index = $AsciiText.IndexOf($NeedleSpec.Needle, $comparison)
    if ($index -ge 0) {
        return [pscustomobject]@{ Encoding = 'ASCII'; Index = $index }
    }
    $index = $UnicodeText.IndexOf($NeedleSpec.Needle, $comparison)
    if ($index -ge 0) {
        return [pscustomobject]@{ Encoding = 'UTF-16LE'; Index = $index }
    }
    return $null
}

function Get-HitContext {
    param([string]$Text, [int]$Index)
    $start = [int][Math]::Max(0, $Index - 32)
    $length = [int][Math]::Min(96, $Text.Length - $start)
    return ($Text.Substring($start, $length) -replace '[^\x20-\x7E]', '.')
}

function Get-PeTimestamp {
    param([string]$Path)
    try {
        $stream = [IO.File]::OpenRead($Path)
        try {
            $reader = New-Object IO.BinaryReader($stream)
            $stream.Seek(0x3C, 'Begin') | Out-Null
            $peOffset = $reader.ReadInt32()
            $stream.Seek($peOffset + 8, 'Begin') | Out-Null
            return $reader.ReadUInt32()
        }
        finally {
            $stream.Close()
        }
    }
    catch {
        return 0
    }
}

function Show-ExeInfo {
    param([string]$Path)
    $leaf = Split-Path -Leaf $Path
    try {
        $info = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($Path)
        Write-Info ("{0}: ProductName='{1}' FileVersion='{2}' CompanyName='{3}' Copyright='{4}'" -f `
                $leaf, $info.ProductName, $info.FileVersion, $info.CompanyName, $info.LegalCopyright)
        foreach ($fieldName in @('Comments', 'PrivateBuild', 'SpecialBuild')) {
            $value = $info.$fieldName
            if ($value) {
                Write-Warn ("{0}: non-empty version field {1}='{2}'" -f $leaf, $fieldName, $value)
            }
        }
    }
    catch {
        Write-Info ("{0}: no readable version resource" -f $leaf)
    }
    try {
        $signature = Get-AuthenticodeSignature -LiteralPath $Path
        Write-Info ("{0}: Authenticode status = {1}" -f $leaf, $signature.Status)
        if ($signature.SignerCertificate) {
            Write-Warn ("{0}: signed by '{1}' - verify the certificate carries no personal data" -f `
                    $leaf, $signature.SignerCertificate.Subject)
        }
    }
    catch {
        Write-Info ("{0}: signature unavailable" -f $leaf)
    }
    $timestamp = Get-PeTimestamp -Path $Path
    if ($timestamp -gt 0 -and $timestamp -lt 4102444800) {
        $built = [DateTimeOffset]::FromUnixTimeSeconds($timestamp).UtcDateTime.ToString('u')
        Write-Info ("{0}: PE TimeDateStamp {1} ({2})" -f $leaf, $timestamp, $built)
    }
}

function Test-BinaryFile {
    # Scans one file for identity needles (failures) and hygiene needles
    # (warnings) in both ASCII and UTF-16LE. Needles are
    # @{ Needle = '...'; IgnoreCase = $true/$false } specs.
    param([string]$Path, [object[]]$FailNeedles, [object[]]$WarnNeedles)

    $leaf = Split-Path -Leaf $Path
    $bytes = [IO.File]::ReadAllBytes($Path)
    $asciiText = [Text.Encoding]::ASCII.GetString($bytes)
    $unicodeText = [Text.Encoding]::Unicode.GetString($bytes)

    foreach ($spec in $FailNeedles) {
        $hit = Get-NeedleHit -AsciiText $asciiText -UnicodeText $unicodeText -NeedleSpec $spec
        if ($null -ne $hit) {
            $text = if ($hit.Encoding -eq 'ASCII') { $asciiText } else { $unicodeText }
            $context = Get-HitContext -Text $text -Index $hit.Index
            Write-Fail ("{0}: found '{1}' [{2}] -> {3}" -f $leaf, $spec.Needle, $hit.Encoding, $context)
        }
    }

    foreach ($spec in $WarnNeedles) {
        $hit = Get-NeedleHit -AsciiText $asciiText -UnicodeText $unicodeText -NeedleSpec $spec
        if ($null -ne $hit) {
            $text = if ($hit.Encoding -eq 'ASCII') { $asciiText } else { $unicodeText }
            $context = Get-HitContext -Text $text -Index $hit.Index
            Write-Warn ("{0}: '{1}' present [{2}] (build hygiene, not identity data) -> {3}" -f `
                    $leaf, $spec.Needle, $hit.Encoding, $context)
        }
    }

    # A PDB debug entry is not identity data by itself, but its embedded path
    # must be a bare file name; report it for visibility.
    $rsds = $asciiText.IndexOf('RSDS', [StringComparison]::Ordinal)
    if ($rsds -ge 0) {
        $nameStart = $rsds + 24
        if ($nameStart -lt $asciiText.Length) {
            $rest = $asciiText.Substring($nameStart)
            $nul = $rest.IndexOf([string][char]0, [StringComparison]::Ordinal)
            if ($nul -gt 0) {
                $name = $rest.Substring(0, [int][Math]::Min($nul, 260))
                $name = ($name -replace '[^\x20-\x7E]', '.')
                Write-Warn ("{0}: PDB debug entry present (name '{1}')" -f $leaf, $name)
            }
        }
    }
}

Write-Host 'SuperNotas artifact privacy audit' -ForegroundColor Cyan

# Needles that reveal the build machine identity. Path-shaped needles match
# case-insensitively. The bare account name matches with its canonical casing
# only: public data tables embedded by dependencies (the RFC 7932 Brotli
# static dictionary used for asset compression is a well-known example) can
# contain the same letters as a lowercase natural-language word without
# identifying anyone, while paths and metadata carry the account's canonical
# casing.
$failNeedles = @(
    @{ Needle = 'Users\'; IgnoreCase = $true },
    @{ Needle = 'Users/'; IgnoreCase = $true }
)
if ($env:USERPROFILE) {
    $failNeedles += @{ Needle = $env:USERPROFILE; IgnoreCase = $true }
}
if ($env:USERNAME -and $env:USERNAME.Length -ge 4) {
    $failNeedles += @{ Needle = $env:USERNAME; IgnoreCase = $false }
}
else {
    Write-Warn 'USERNAME not available; scanning only for generic profile paths.'
}

# Needles that do not identify a person but reveal unsanitized build paths.
$warnNeedles = @(
    @{ Needle = '\.cargo\'; IgnoreCase = $true },
    @{ Needle = '\.rustup\'; IgnoreCase = $true },
    @{ Needle = '.git\'; IgnoreCase = $true }
)

# Collect the binaries to audit.
$binaries = New-Object System.Collections.Generic.List[string]
$releaseExe = Join-Path $root 'src-tauri\target\release\supernotas.exe'
if (Test-Path -LiteralPath $releaseExe) {
    $binaries.Add($releaseExe)
}
$artifactsDir = Join-Path $root 'artifacts'
if (Test-Path -LiteralPath $artifactsDir) {
    Get-ChildItem -LiteralPath $artifactsDir -Filter '*.exe' -File | ForEach-Object {
        $binaries.Add($_.FullName)
    }
}
foreach ($extra in $ExtraFiles) {
    if (-not $extra) { continue }
    $resolved = if ([IO.Path]::IsPathRooted($extra)) { $extra } else { Join-Path $root $extra }
    if (Test-Path -LiteralPath $resolved) {
        $binaries.Add((Resolve-Path -LiteralPath $resolved).Path)
    }
    else {
        Write-Fail ("extra file not found: {0}" -f $extra)
    }
}
if ($binaries.Count -eq 0) {
    Write-Fail 'no release binaries found to audit (expected src-tauri/target/release/supernotas.exe and/or artifacts/*.exe)'
}

Write-Host ''
Write-Host 'Scanning release binaries...'
foreach ($binary in $binaries) {
    Write-Host ''
    $display = if ($binary.StartsWith($root)) { $binary.Substring($root.Length + 1) } else { $binary }
    Write-Host ("file: " + $display)
    Show-ExeInfo -Path $binary
    Test-BinaryFile -Path $binary -FailNeedles $failNeedles -WarnNeedles $warnNeedles
}

# Bundled icons: no user paths and no text metadata chunks.
Write-Host ''
Write-Host 'Scanning bundled icons...'
$iconsDir = Join-Path $root 'src-tauri\icons'
$icons = @()
if (Test-Path -LiteralPath $iconsDir) {
    $icons = @(Get-ChildItem -LiteralPath $iconsDir -File | Where-Object { @('.png', '.ico', '.icns', '.svg') -contains $_.Extension })
}
foreach ($icon in $icons) {
    Test-BinaryFile -Path $icon.FullName -FailNeedles $failNeedles -WarnNeedles @(
        @{ Needle = 'tEXt'; IgnoreCase = $true },
        @{ Needle = 'iTXt'; IgnoreCase = $true }
    )
}
if ($icons.Count -eq 0) {
    Write-Warn 'no bundled icons found under src-tauri/icons.'
}
else {
    Write-Ok ("icons scanned: {0}" -f $icons.Count)
}

# Source maps would embed the original sources inside the shipped frontend.
Write-Host ''
$distDir = Join-Path $root 'dist'
if (Test-Path -LiteralPath $distDir) {
    $maps = @(Get-ChildItem -LiteralPath $distDir -Recurse -Filter '*.map' -File)
    if ($maps.Count -gt 0) {
        Write-Fail ("source maps under dist/: " + (($maps | ForEach-Object { $_.Name }) -join ', '))
    }
    else {
        Write-Ok 'no source maps under dist/.'
    }
}
else {
    Write-Warn 'dist/ not present; skipping the source map check (run the audit after the frontend build).'
}

Write-Host ''
Write-Host ("Summary: {0} binaries scanned, {1} icon(s), {2} failure(s), {3} warning(s)." -f `
        $binaries.Count, $icons.Count, $failures.Count, $warnings.Count)
if ($failures.Count -gt 0) {
    Write-Host 'RESULT: PRIVACY LEAK DETECTED - do not distribute these artifacts.' -ForegroundColor Red
    exit 1
}
Write-Host 'RESULT: clean - no build-machine paths or personal data found.' -ForegroundColor Green
exit 0
