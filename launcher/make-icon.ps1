# Draws the launcher icon (a neon binary shield, matching the knight's shield) into icon.ico.
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot 'icon.ico'
$sizes = 16, 32, 48, 256
$pngs = @()
foreach ($s in $sizes) {
  $bmp = New-Object System.Drawing.Bitmap $s, $s
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)
  $k = $s / 256.0
  $pts = @(
    (New-Object System.Drawing.PointF (128*$k), (14*$k)),
    (New-Object System.Drawing.PointF (226*$k), (50*$k)),
    (New-Object System.Drawing.PointF (218*$k), (150*$k)),
    (New-Object System.Drawing.PointF (128*$k), (244*$k)),
    (New-Object System.Drawing.PointF (38*$k), (150*$k)),
    (New-Object System.Drawing.PointF (30*$k), (50*$k))
  )
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddCurve($pts, 0.25)
  $path.CloseFigure()
  $fill = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Point 0, 0), (New-Object System.Drawing.Point 0, $s), ([System.Drawing.Color]::FromArgb(255, 22, 52, 104)), ([System.Drawing.Color]::FromArgb(255, 6, 14, 34))
  $g.FillPath($fill, $path)
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 85, 214, 255)), ([Math]::Max(1.5, 14 * $k))
  $pen.LineJoin = 'Round'
  $g.DrawPath($pen, $path)
  if ($s -ge 32) {
    $fs = [Math]::Max(5, 30 * $k)
    $font = New-Object System.Drawing.Font 'Consolas', $fs, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    $br = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 150, 230, 255))
    $sf = New-Object System.Drawing.StringFormat; $sf.Alignment = 'Center'
    $rows = '1010', '0110', '1001', '01'
    for ($r = 0; $r -lt $rows.Count; $r++) {
      $g.DrawString($rows[$r], $font, $br, (128 * $k), ((58 + $r * 38) * $k), $sf)
    }
  } else {
    $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 150, 230, 255))), 7, 5, 2, 6)
  }
  $g.Dispose()
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngs += , $ms.ToArray()
  $bmp.Dispose()
}
# ICO container with PNG-compressed entries
$fsOut = [System.IO.File]::Create($out)
$w = New-Object System.IO.BinaryWriter $fsOut
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $s = $sizes[$i]; $dim = if ($s -ge 256) { 0 } else { $s }
  $w.Write([Byte]$dim); $w.Write([Byte]$dim); $w.Write([Byte]0); $w.Write([Byte]0)
  $w.Write([UInt16]1); $w.Write([UInt16]32)
  $w.Write([UInt32]$pngs[$i].Length); $w.Write([UInt32]$offset)
  $offset += $pngs[$i].Length
}
foreach ($p in $pngs) { $w.Write($p) }
$w.Close()
Write-Host "Wrote $out"
