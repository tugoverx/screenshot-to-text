Add-Type -AssemblyName System.Drawing

function New-RoundedRectPath($x, $y, $w, $h, $r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Make-Icon($size, $path) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

  # Gradient background (indigo -> purple), rounded corners
  $bgPath = New-RoundedRectPath 0 0 $size $size ([int]($size * 0.22))
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Rectangle(0, 0, $size, $size)),
    [System.Drawing.Color]::FromArgb(255, 99, 102, 241),
    [System.Drawing.Color]::FromArgb(255, 118, 75, 162),
    [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal)
  $g.FillPath($bgBrush, $bgPath)

  # White "document" card
  $docW = [int]($size * 0.56)
  $docH = [int]($size * 0.66)
  $docX = [int](($size - $docW) / 2)
  $docY = [int](($size - $docH) / 2)
  $docPath = New-RoundedRectPath $docX $docY $docW $docH ([int]($size * 0.08))
  $g.FillPath([System.Drawing.Brushes]::White, $docPath)

  # Three text lines inside the card
  $lineBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 79, 70, 229))
  $lineH = [Math]::Max(1, [int]($size * 0.07))
  $lineW = [int]($docW * 0.62)
  $lineX = $docX + [int](($docW - $lineW) / 2)
  $gap = [int]($docH * 0.22)
  $startY = $docY + [int]($docH * 0.22)
  for ($i = 0; $i -lt 3; $i++) {
    $ly = $startY + $i * $gap
    $w = if ($i -eq 2) { [int]($lineW * 0.6) } else { $lineW }
    $g.FillRectangle($lineBrush, $lineX, $ly, $w, $lineH)
  }

  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output "created $path"
}

$dir = Join-Path $PSScriptRoot '..\public\icons'
Make-Icon 16 (Join-Path $dir 'icon16.png')
Make-Icon 48 (Join-Path $dir 'icon48.png')
Make-Icon 128 (Join-Path $dir 'icon128.png')