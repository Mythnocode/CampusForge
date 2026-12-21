param([string]$Path, [string]$OutDir = '', [int]$MinArea = 250, [int]$Scale = 3)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Collections.Generic;
public class MapBlob { public int Id; public int MinX, MinY, MaxX, MaxY; public double Cx, Cy; public int Area; }
public static class MapImage2 {
    public static List<MapBlob> YellowBlobs(string path, int minArea) {
        using (var bmp = new Bitmap(path)) {
            int w = bmp.Width, h = bmp.Height;
            var mask = new bool[w * h];
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                Color c = bmp.GetPixel(x, y);
                if (c.R > 200 && c.G > 150 && c.B < 130 && c.R - c.B > 80) mask[y * w + x] = true;
            }
            var seen = new bool[w * h];
            var result = new List<MapBlob>();
            var q = new Queue<int>();
            int id = 0;
            for (int i = 0; i < mask.Length; i++) {
                if (!mask[i] || seen[i]) continue;
                q.Clear(); q.Enqueue(i); seen[i] = true;
                int minX = w, minY = h, maxX = -1, maxY = -1, area = 0; double sx = 0, sy = 0;
                while (q.Count > 0) {
                    int p = q.Dequeue(); int x = p % w, y = p / w;
                    area++; sx += x; sy += y;
                    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
                    for (int k = 0; k < 4; k++) {
                        int nx = x + (k == 0 ? 1 : k == 1 ? -1 : 0), ny = y + (k == 2 ? 1 : k == 3 ? -1 : 0);
                        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                        int ni = ny * w + nx;
                        if (mask[ni] && !seen[ni]) { seen[ni] = true; q.Enqueue(ni); }
                    }
                }
                if (area >= minArea) { id++; result.Add(new MapBlob { Id = id, MinX = minX, MinY = minY, MaxX = maxX, MaxY = maxY, Cx = sx / area, Cy = sy / area, Area = area }); }
            }
            return result;
        }
    }
    public static void CropUpscale(string src, int x, int y, int w, int h, int scale, string dst) {
        using (var bmp = new Bitmap(src)) {
            int pad = 10;
            int sx = Math.Max(0, x - pad), sy = Math.Max(0, y - pad);
            int sw = Math.Min(bmp.Width - sx, w + pad * 2), sh = Math.Min(bmp.Height - sy, h + pad * 2);
            using (var outBmp = new Bitmap(sw * scale, sh * scale)) {
                using (var g = Graphics.FromImage(outBmp)) {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    g.Clear(Color.White);
                    g.DrawImage(bmp, new Rectangle(0, 0, sw * scale, sh * scale), new Rectangle(sx, sy, sw, sh), GraphicsUnit.Pixel);
                }
                outBmp.Save(dst, ImageFormat.Png);
            }
        }
    }
}
'@
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    $netTask.Result
}
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('zh-Hans')) }
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US')) }
function OcrFile($p) {
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($p)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $lines = @()
    foreach ($line in $result.Lines) {
        $words = @()
        foreach ($w in $line.Words) { $r = $w.BoundingRect; $words += @{ text = $w.Text; x = [Math]::Round($r.X, 1); y = [Math]::Round($r.Y, 1); w = [Math]::Round($r.Width, 1); h = [Math]::Round($r.Height, 1) } }
        $lines += @{ text = $line.Text; x = [Math]::Round(($line.Words | ForEach-Object { $_.BoundingRect.X } | Measure-Object -Minimum).Minimum, 1); y = [Math]::Round(($line.Words | ForEach-Object { $_.BoundingRect.Y } | Measure-Object -Minimum).Minimum, 1); words = $words }
    }
    $stream.Dispose()
    return $lines
}
if (-not $OutDir) { $OutDir = Join-Path $env:TEMP ('campus-ocr-' + [Guid]::NewGuid().ToString('N')) }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path
$Path = (Resolve-Path $Path).Path
$blobs = [MapImage2]::YellowBlobs($Path, $MinArea)
$bmp = New-Object System.Drawing.Bitmap $Path
$w = $bmp.Width; $h = $bmp.Height; $bmp.Dispose()
$outBlobs = @()
foreach ($b in $blobs) {
    $crop = Join-Path $OutDir ("blob-" + $b.Id + ".png")
    [MapImage2]::CropUpscale($Path, $b.MinX, $b.MinY, ($b.MaxX - $b.MinX + 1), ($b.MaxY - $b.MinY + 1), $Scale, $crop)
    $lines = OcrFile $crop
    $txt = ($lines | ForEach-Object { $_.text }) -join ' '
    $outBlobs += @{ id = $b.Id; minX = $b.MinX; minY = $b.MinY; maxX = $b.MaxX; maxY = $b.MaxY; cx = [Math]::Round($b.Cx, 1); cy = [Math]::Round($b.Cy, 1); area = $b.Area; text = $txt.Trim() }
}
$fullLines = OcrFile $Path
$legendPath = Join-Path $OutDir 'legend.png'
[MapImage2]::CropUpscale($Path, [int]($w * 0.14), [int]($h * 0.70), [int]($w * 0.86), [int]($h * 0.28), 2, $legendPath)
$legendLines = OcrFile $legendPath
$out = @{ width = $w; height = $h; lang = $engine.RecognizerLanguage.LanguageTag; blobs = $outBlobs; lines = @($fullLines | ForEach-Object { @{ text = $_.text; x = $_.x; y = $_.y } }); legendLines = @($legendLines | ForEach-Object { @{ text = $_.text; x = $_.x; y = $_.y } }) }
$out | ConvertTo-Json -Depth 6 -Compress
