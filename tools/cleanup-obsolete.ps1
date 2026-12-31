<#
.SYNOPSIS
  清理 hex_snake 專案中過期的 SKILL、重複歷史文件與根目錄除錯雜檔。
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tools/cleanup-obsolete.ps1 -WhatIf
  powershell -ExecutionPolicy Bypass -File tools/cleanup-obsolete.ps1
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param()

$Root = Split-Path -Parent $PSScriptRoot

$ObsoleteDirs = @(
  "skills/hex-snake-director",
  "skills/hex-snake-ui-events",
  "skills/hex-snake-render-visuals",
  "skills/hex-snake-runtime-gameplay",
  "skills/hex-snake-data-steward",
  "skills/hex-snake-i18n-localization",
  "skills/hex-snake-market-science"
)

$ObsoleteFiles = @(
  "app-deployment-plan.md",
  "pre-app-optimization-plan.md",
  "doc/project-management.md",
  "doc/follow-up-execution-list.md",
  "doc/local-multiplayer-progress-plan.md",
  "doc/es-module-core-bootstrap-checklist.md",
  "doc/es-module-export-map.md",
  "doc/es-module-loader-plan.md",
  "doc/es-module-production-strategy.md",
  "doc/es-module-split-map.md",
  "doc/legacy-global-dependencies.md",
  "doc/state-boundary-audit.md",
  "tools/audit-esm-export-map.js",
  "tools/audit-legacy-globals.js",
  "tools/audit-state-boundary.js",
  "{}",
  "+",
  "`$err",
  "`$out"
)

foreach ($rel in $ObsoleteDirs) {
  $target = Join-Path $Root $rel
  if (Test-Path -LiteralPath $target) {
    if ($PSCmdlet.ShouldProcess($rel, "Remove directory")) {
      Remove-Item -LiteralPath $target -Recurse -Force
      Write-Host "Removed dir:  $rel"
    }
  }
}

foreach ($rel in $ObsoleteFiles) {
  $target = Join-Path $Root $rel
  if (Test-Path -LiteralPath $target) {
    if ($PSCmdlet.ShouldProcess($rel, "Remove file")) {
      Remove-Item -LiteralPath $target -Force
      Write-Host "Removed file: $rel"
    }
  }
}

Get-ChildItem -LiteralPath $Root -Filter "*.log" -File -ErrorAction SilentlyContinue | ForEach-Object {
  if ($PSCmdlet.ShouldProcess($_.Name, "Remove root log")) {
    Remove-Item -LiteralPath $_.FullName -Force
    Write-Host "Removed log:  $($_.Name)"
  }
}

Write-Host "Cleanup complete. Active TODO is in TODO.md."
