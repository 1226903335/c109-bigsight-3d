<#
.SYNOPSIS
  Bundles C109 Tokyo Big Sight 3D Navigator into a 100% self-contained single-file
  HTML (c109-offline.html) that runs directly from file:// or local phone storage
  with ZERO network requests, ZERO CORS module issues, and ZERO external dependencies.
#>
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (-not $root) { $root = 'c:\Users\Administrator\.gemini\antigravity\scratch\transit-slack-bot\c109-bigsight-3d' }
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Read-Utf8([string]$rel) {
  return [System.IO.File]::ReadAllText((Join-Path $root ($rel -replace '/', '\')), $utf8NoBom)
}

function Escape-ScriptClose([string]$code) {
  return [regex]::Replace($code, '</(script)', '<\/$1', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
}

function Spec-ToKey([string]$spec) {
  if ($spec -eq 'three') { return 'three' }
  $name = [System.IO.Path]::GetFileNameWithoutExtension($spec)
  return $name
}

function Bundle-Three([string]$src) {
  $m = [regex]::Match($src, 'export\s*\{([\s\S]*?)\}\s*;?\s*$')
  if (-not $m.Success) { throw 'Could not locate export{...} tail in three.module.min.js' }
  $body = $src.Substring(0, $m.Index)
  $items = $m.Groups[1].Value -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' }
  $pairs = New-Object System.Collections.Generic.List[string]
  foreach ($it in $items) {
    if ($it -match '^(.+?)\s+as\s+(.+?)$') {
      $pairs.Add("$($Matches[2].Trim()):$($Matches[1].Trim())")
    } else {
      $pairs.Add("${it}:${it}")
    }
  }
  $ret = 'return {' + ($pairs -join ',') + '};'
  return "__MODS['three']=(function(){`n" + (Escape-ScriptClose $body) + "`n" + $ret + "`n})();"
}

function Bundle-Module([string]$key, [string]$src) {
  $exports = New-Object System.Collections.Generic.List[string]
  $s = $src

  # 1. import * as NAME from 'SPEC';
  $s = [regex]::Replace($s, '(?m)^\s*import\s+\*\s+as\s+(\w+)\s+from\s+[''"]([^''"]+)[''"]\s*;?', {
    param($m)
    $alias = $m.Groups[1].Value
    $k = Spec-ToKey $m.Groups[2].Value
    return "const $alias = __MODS['$k'];"
  })

  # 2. import { ... } from 'SPEC'; (single or multi-line)
  $s = [regex]::Replace($s, '(?m)^\s*import\s*\{([\s\S]*?)\}\s*from\s*[''"]([^''"]+)[''"]\s*;?', {
    param($m)
    $inner = [regex]::Replace($m.Groups[1].Value, '\b(\w+)\s+as\s+(\w+)\b', '$1: $2')
    $k = Spec-ToKey $m.Groups[2].Value
    return "const {$inner} = __MODS['$k'];"
  })

  # 3. export { A, B };
  $s = [regex]::Replace($s, '(?m)^\s*export\s*\{([\s\S]*?)\}\s*;?', {
    param($m)
    foreach ($it in ($m.Groups[1].Value -split ',')) {
      $t = $it.Trim()
      if (-not $t) { continue }
      if ($t -match '^(\w+)\s+as\s+(\w+)$') {
        $exports.Add("$($Matches[2]): $($Matches[1])")
      } else {
        $exports.Add($t)
      }
    }
    return ''
  })

  # 4. export const/let/var/function/async function/class NAME
  $s = [regex]::Replace($s, '(?m)^(\s*)export\s+((?:async\s+)?(?:function|class|const|let|var))\s+(\w+)', {
    param($m)
    $exports.Add($m.Groups[3].Value)
    return "$($m.Groups[1].Value)$($m.Groups[2].Value) $($m.Groups[3].Value)"
  })

  $retLine = if ($exports.Count -gt 0) { 'return { ' + ($exports -join ', ') + ' };' } else { 'return {};' }
  return "// === MODULE: $key ===`n__MODS['$key'] = (function(){`n" + (Escape-ScriptClose $s) + "`n$retLine`n})();"
}

$html = Read-Utf8 'index.html'
$css = Read-Utf8 'styles.css'
$svgBytes = [System.IO.File]::ReadAllBytes((Join-Path $root 'icon.svg'))
$svgDataUri = 'data:image/svg+xml;base64,' + [Convert]::ToBase64String($svgBytes)

$chunks = New-Object System.Collections.Generic.List[string]
$chunks.Add("window.__C109_OFFLINE_STANDALONE__ = true;")
$chunks.Add("(function(){")
$chunks.Add("const __MODS = Object.create(null);")
$chunks.Add((Bundle-Three (Read-Utf8 'vendor/three.module.min.js')))

$orderedMods = @(
  @('OrbitControls', 'vendor/OrbitControls.js'),
  @('venue-data', 'js/venue-data.js'),
  @('circle-catalog', 'js/circle-catalog.js'),
  @('mail-order', 'js/mail-order.js'),
  @('corp-freebies', 'js/corp-freebies.js'),
  @('tracker-store', 'js/tracker-store.js'),
  @('pathfinder', 'js/pathfinder.js'),
  @('day-plans', 'js/day-plans.js'),
  @('pdr', 'js/pdr.js'),
  @('scene3d', 'js/scene3d.js'),
  @('app', 'js/app.js')
)
foreach ($pair in $orderedMods) {
  $chunks.Add((Bundle-Module $pair[0] (Read-Utf8 $pair[1])))
}
$chunks.Add("})();")

$bundleJs = $chunks -join "`n`n"

# Inline CSS, SVG icon, remove manifest/importmap/SW/external module script
$out = $html
$out = [regex]::Replace($out, '\s*<link\s+rel="manifest"[^>]*>', '')
$out = [regex]::Replace($out, 'href="\./icon\.svg"', "href=`"$svgDataUri`"")
$out = [regex]::Replace($out, '<link\s+rel="stylesheet"\s+href="\./styles\.css"\s*/?>', {
  param($m)
  return "<style>`n$css`n</style>"
})
$out = [regex]::Replace($out, '\s*<script\s+type="importmap">[\s\S]*?</script>', '')
$out = [regex]::Replace($out, '<script\s+type="module"\s+src="\./js/app\.js"></script>[\s\S]*?</script>', {
  param($m)
  return "<script>`n$bundleJs`n</script>"
})

$outPath = Join-Path $root 'c109-offline.html'
[System.IO.File]::WriteAllText($outPath, $out, $utf8NoBom)
$lenKB = [Math]::Round((Get-Item $outPath).Length / 1KB, 1)
Write-Output "Built $outPath ($lenKB KB)"
