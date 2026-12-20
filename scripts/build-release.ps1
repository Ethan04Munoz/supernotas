# SuperNotas release build.
#
# Full release gate plus privacy-sanitized packaging:
#   1. npm run check     (typecheck, lint, format, unit tests, cargo fmt/clippy/test)
#   2. npm run test:e2e  (frontend build + Playwright suite)
#   3. npm run tauri build with build-machine path remapping (see below)
#   4. Copies the NSIS installer and the portable exe into artifacts/
#   5. Runs scripts/audit-artifacts.ps1 and fails the release on any leak
#
# Step 3 sets CARGO_ENCODED_RUSTFLAGS with --remap-path-prefix flags that
# rewrite absolute build-machine paths (user profile, cargo registry, git
# checkouts) into placeholders. rustc embeds the source path of every panic
# location, and registry dependencies are compiled from an absolute path
# inside the user's home directory, so without this step the release binary
# would carry the developer's profile path in its strings. The prefixes are
# read from the current session environment, so no build-machine path is
# stored in the repository.
#
# Once Cargo 1.101 is stable, prefer the built-in profile setting
# `trim-paths = "object"` under [profile.release] in src-tauri/Cargo.toml and
# drop the remapping from this wrapper.

param(
    # Skip the npm check/e2e gates for a quick local rebuild.
    [switch]$SkipChecks
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    if (-not $SkipChecks) {
        Write-Host '==> npm run check' -ForegroundColor Cyan
        npm run check
        if ($LASTEXITCODE -ne 0) { throw 'release gate failed: npm run check' }

        Write-Host '==> npm run test:e2e' -ForegroundColor Cyan
        npm run test:e2e
        if ($LASTEXITCODE -ne 0) { throw 'release gate failed: npm run test:e2e' }
    }

    # Remap absolute build-machine paths to identity-free placeholders.
    # rustc applies the last matching remap, so the broad user-profile rule
    # comes first and the more specific cargo rules come last.
    if ($env:RUSTFLAGS) {
        throw 'RUSTFLAGS is already set in this session; unset it so this script controls path remapping.'
    }
    if (-not $env:USERPROFILE) {
        throw 'USERPROFILE is not set; cannot derive the build-machine paths to remap.'
    }
    $remapTargets = @(
        @{ From = $env:USERPROFILE; To = '[user]' },
        @{ From = (Join-Path $env:USERPROFILE '.cargo\registry\src'); To = '[registry]' },
        @{ From = (Join-Path $env:USERPROFILE '.cargo\git\checkouts'); To = '[git-checkouts]' }
    )
    $remapArgs = @()
    foreach ($target in $remapTargets) {
        if (-not $target.From) { continue }
        if ($target.From.IndexOf('=') -ge 0) {
            throw ("cannot remap a path containing '=': " + $target.From)
        }
        $remapArgs += ("--remap-path-prefix=" + $target.From + "=" + $target.To)
    }
    # The encoded form tolerates spaces in paths; 0x1F separates arguments.
    $env:CARGO_ENCODED_RUSTFLAGS = ($remapArgs -join [string][char]0x1F)

    Write-Host '==> npm run tauri build (build-machine path remapping enabled)' -ForegroundColor Cyan
    npm run tauri build
    if ($LASTEXITCODE -ne 0) { throw 'release gate failed: npm run tauri build' }

    # Package the artifacts.
    $tauriConf = Get-Content -LiteralPath (Join-Path $root 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json
    $product = $tauriConf.productName
    $version = $tauriConf.version

    $artifactsDir = Join-Path $root 'artifacts'
    New-Item -ItemType Directory -Force -Path $artifactsDir | Out-Null

    $pairs = @(
        @{
            Source      = Join-Path $root ("src-tauri\target\release\bundle\nsis\" + $product + "_" + $version + "_x64-setup.exe")
            Destination = Join-Path $artifactsDir ($product + "_" + $version + "_x64-setup.exe")
        },
        @{
            Source      = Join-Path $root 'src-tauri\target\release\supernotas.exe'
            Destination = Join-Path $artifactsDir ($product + "_" + $version + "_portable.exe")
        }
    )
    foreach ($pair in $pairs) {
        if (-not (Test-Path -LiteralPath $pair.Source)) {
            throw ("expected build output not found: " + $pair.Source)
        }
        Copy-Item -LiteralPath $pair.Source -Destination $pair.Destination -Force
        $hash = (Get-FileHash -LiteralPath $pair.Destination -Algorithm SHA256).Hash
        $size = (Get-Item -LiteralPath $pair.Destination).Length
        Write-Host ("packaged: {0} ({1} bytes, SHA-256 {2})" -f (Split-Path -Leaf $pair.Destination), $size, $hash) -ForegroundColor Cyan
    }

    Write-Host '==> artifact privacy audit' -ForegroundColor Cyan
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'audit-artifacts.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'release gate failed: artifact privacy audit' }

    Write-Host 'Release completed: artifacts are sanitized and audited.' -ForegroundColor Green
}
finally {
    Pop-Location
}
