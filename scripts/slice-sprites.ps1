$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$repoRoot = Split-Path -Parent $PSScriptRoot
$uiDir = Join-Path $repoRoot 'packages\web\src\ui'
$outDir = Join-Path $uiDir 'sprites'

if (-not (Test-Path $outDir)) {
  New-Item -ItemType Directory -Path $outDir | Out-Null
}

function Slice-Sprite {
  param(
    [System.Drawing.Bitmap]$Bitmap,
    [string]$Name,
    [int]$Rx,
    [int]$Ry,
    [int]$Rw,
    [int]$Rh,
    [int]$MaxDim = 256
  )

  $x0 = [Math]::Max(0, $Rx)
  $y0 = [Math]::Max(0, $Ry)
  $x1 = [Math]::Min($Bitmap.Width - 1, $Rx + $Rw - 1)
  $y1 = [Math]::Min($Bitmap.Height - 1, $Ry + $Rh - 1)

  $minX = $x1 + 1
  $minY = $y1 + 1
  $maxX = $x0 - 1
  $maxY = $y0 - 1

  for ($y = $y0; $y -le $y1; $y++) {
    for ($x = $x0; $x -le $x1; $x++) {
      if ($Bitmap.GetPixel($x, $y).A -gt 12) {
        if ($x -lt $minX) { $minX = $x }
        if ($x -gt $maxX) { $maxX = $x }
        if ($y -lt $minY) { $minY = $y }
        if ($y -gt $maxY) { $maxY = $y }
      }
    }
  }

  if ($maxX -lt $minX -or $maxY -lt $minY) {
    throw "No non-transparent pixels found for '$Name' in rect ($Rx, $Ry, $Rw, $Rh)."
  }

  $pad = 4
  $cropX = [Math]::Max($x0, $minX - $pad)
  $cropY = [Math]::Max($y0, $minY - $pad)
  $cropR = [Math]::Min($x1, $maxX + $pad)
  $cropB = [Math]::Min($y1, $maxY + $pad)
  $cropW = $cropR - $cropX + 1
  $cropH = $cropB - $cropY + 1

  $scale = 1.0
  $largest = [Math]::Max($cropW, $cropH)
  if ($largest -gt $MaxDim) {
    $scale = $MaxDim / [double]$largest
  }

  $dstW = [Math]::Max(1, [int][Math]::Round($cropW * $scale))
  $dstH = [Math]::Max(1, [int][Math]::Round($cropH * $scale))

  $dest = New-Object System.Drawing.Bitmap($dstW, $dstH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $gfx = [System.Drawing.Graphics]::FromImage($dest)
  try {
    $gfx.Clear([System.Drawing.Color]::Transparent)
    $gfx.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
    $gfx.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $gfx.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropW, $cropH)
    $dstRect = New-Object System.Drawing.Rectangle(0, 0, $dstW, $dstH)
    $gfx.DrawImage($Bitmap, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  } finally {
    $gfx.Dispose()
  }

  $outPath = Join-Path $outDir "$Name.png"
  $dest.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $dest.Dispose()

  Write-Output "  [OK] $Name.png (${cropW}x${cropH} -> ${dstW}x${dstH})"
}

# 1. Plancha.png (25 sprites, maxDim = 256)
Write-Output 'Slicing Plancha.png...'
$plancha = [System.Drawing.Bitmap]::new((Join-Path $uiDir 'Plancha.png'))
try {
  # Meeples (y=96, h=240)
  Slice-Sprite $plancha 'meeple_marquise'  450  96 330 240 256
  Slice-Sprite $plancha 'meeple_eyrie'     800  96 360 240 256
  Slice-Sprite $plancha 'meeple_alliance' 1180  96 330 240 256
  Slice-Sprite $plancha 'meeple_vagabond' 1540  96 360 240 256

  # Buildings & Keep
  Slice-Sprite $plancha 'building_sawmill'         70 465 365 275 256
  Slice-Sprite $plancha 'building_workshop'       455 435 330 305 256
  Slice-Sprite $plancha 'building_recruiter'      810 465 345 275 256
  Slice-Sprite $plancha 'token_keep'             1175 440 370 300 256
  Slice-Sprite $plancha 'building_roost'         1580 430 280 310 256
  Slice-Sprite $plancha 'building_alliance_base' 1890 465 390 275 256

  # Tokens (y=858, h=188)
  Slice-Sprite $plancha 'token_wood'        500 858 280 188 256
  Slice-Sprite $plancha 'token_sympathy'    880 858 240 188 256
  Slice-Sprite $plancha 'token_ruin'       1170 858 340 188 256
  Slice-Sprite $plancha 'token_battle_die' 1580 858 240 188 256

  # Suits (y=1164, h=192)
  Slice-Sprite $plancha 'suit_fox'     560 1164 260 192 256
  Slice-Sprite $plancha 'suit_rabbit'  880 1164 260 192 256
  Slice-Sprite $plancha 'suit_mouse'  1200 1164 260 192 256
  Slice-Sprite $plancha 'suit_bird'   1520 1164 260 192 256

  # Items (y=1474, h=192)
  Slice-Sprite $plancha 'item_boot'      120 1474 260 192 256
  Slice-Sprite $plancha 'item_bag'       440 1474 240 192 256
  Slice-Sprite $plancha 'item_crossbow'  730 1474 270 192 256
  Slice-Sprite $plancha 'item_hammer'   1040 1474 260 192 256
  Slice-Sprite $plancha 'item_sword'    1350 1474 250 192 256
  Slice-Sprite $plancha 'item_tea'      1640 1474 280 192 256
  Slice-Sprite $plancha 'item_coin'     1960 1474 280 192 256
} finally {
  $plancha.Dispose()
}

# 2. iconos.png (16 sprites)
Write-Output 'Slicing iconos.png...'
$iconos = [System.Drawing.Bitmap]::new((Join-Path $uiDir 'iconos.png'))
try {
  # Full Crests (maxDim = 420)
  Slice-Sprite $iconos 'crest_marquise'   60  60 890 805 420
  Slice-Sprite $iconos 'crest_eyrie'    1240  60 865 805 420
  Slice-Sprite $iconos 'crest_alliance'   60 910 890 810 420
  Slice-Sprite $iconos 'crest_vagabond' 1250 910 864 810 420

  # Mini side icons (maxDim = 192)
  Slice-Sprite $iconos 'mini_wood'             955  160 170 170 192
  Slice-Sprite $iconos 'mini_keep'             955  340 170 170 192
  Slice-Sprite $iconos 'mini_paw'              955  520 170 170 192
  Slice-Sprite $iconos 'mini_roost'           2110  140 170 190 192
  Slice-Sprite $iconos 'mini_decree'          2110  340 170 175 192
  Slice-Sprite $iconos 'mini_battle_shield'   2110  520 170 170 192
  Slice-Sprite $iconos 'mini_fist'             950 1010 175 185 192
  Slice-Sprite $iconos 'mini_sympathy_shield'  950 1205 175 180 192
  Slice-Sprite $iconos 'mini_base_tent'        950 1395 175 165 192
  Slice-Sprite $iconos 'mini_boot'            2116 1010 170 180 192
  Slice-Sprite $iconos 'mini_bag'             2116 1205 170 180 192
  Slice-Sprite $iconos 'mini_lantern'         2116 1390 170 180 192
} finally {
  $iconos.Dispose()
}

# 3. iconos2.png (14 sprites, maxDim = 256)
Write-Output 'Slicing iconos2.png...'
$iconos2 = [System.Drawing.Bitmap]::new((Join-Path $uiDir 'iconos2.png'))
try {
  # Chunky Suit Medallions (y=170, h=386)
  Slice-Sprite $iconos2 'medallion_fox'     140 170 440 386 256
  Slice-Sprite $iconos2 'medallion_rabbit'  680 170 440 386 256
  Slice-Sprite $iconos2 'medallion_mouse'  1220 170 440 386 256
  Slice-Sprite $iconos2 'medallion_bird'   1760 170 440 386 256

  # Map Elements (y=840, h=266)
  Slice-Sprite $iconos2 'slot_empty'   150 840 310 266 256
  Slice-Sprite $iconos2 'slot_ruin'    580 840 320 266 256
  Slice-Sprite $iconos2 'slot_built'  1010 840 320 266 256
  Slice-Sprite $iconos2 'icon_path'   1430 840 340 266 256
  Slice-Sprite $iconos2 'icon_bridge' 1840 840 380 266 256

  # Status Markers (y=1375, h=207)
  Slice-Sprite $iconos2 'status_crown'    170 1375 270 207 256
  Slice-Sprite $iconos2 'status_battle'   610 1375 260 207 256
  Slice-Sprite $iconos2 'status_sympathy' 1040 1375 260 207 256
  Slice-Sprite $iconos2 'status_keep'     1470 1375 260 207 256
  Slice-Sprite $iconos2 'status_start'    1900 1375 260 207 256
} finally {
  $iconos2.Dispose()
}

# 4. iconos3.png (9 multi-unit warrior sprites, maxDim = 256)
Write-Output 'Slicing iconos3.png...'
$iconos3 = [System.Drawing.Bitmap]::new((Join-Path $uiDir 'iconos3.png'))
try {
  Slice-Sprite $iconos3 'meeple_marquise_duo'     60  253 470 335 256
  Slice-Sprite $iconos3 'meeple_marquise_trio'   545  253 475 335 256
  Slice-Sprite $iconos3 'meeple_marquise_squad' 1040  253 490 335 256

  Slice-Sprite $iconos3 'meeple_eyrie_duo'        60  770 470 338 256
  Slice-Sprite $iconos3 'meeple_eyrie_trio'      545  770 475 338 256
  Slice-Sprite $iconos3 'meeple_eyrie_squad'    1040  770 490 338 256

  Slice-Sprite $iconos3 'meeple_alliance_duo'     60 1300 470 325 256
  Slice-Sprite $iconos3 'meeple_alliance_trio'   545 1300 475 325 256
  Slice-Sprite $iconos3 'meeple_alliance_squad' 1040 1300 490 325 256
} finally {
  $iconos3.Dispose()
}

$count = (Get-ChildItem $outDir -Filter '*.png').Count
Write-Output "Done! Generated $count sprites in $outDir"
