#requires -Version 5.1
[CmdletBinding()]
param(
    [ValidatePattern('\A(data|\.tmp[/\\][a-zA-Z0-9][a-zA-Z0-9_-]*)\z')]
    [string] $DataFolder = 'data'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$folder = Join-Path $root $DataFolder
$database = Join-Path $folder 'kroniki.sqlite'
$files = Join-Path $folder 'files'
$previews = Join-Path $folder 'previews'

# Pracuj wyłącznie w lokalnych katalogach projektu, bez dowiązań poza nim.
function Assert-AtlasPath([string] $Path) {
    $item = Get-Item -LiteralPath $Path -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Pominięto dowiązanie $Path."
    }
}
Assert-AtlasPath (Split-Path -Parent $folder)
Assert-AtlasPath $folder
Assert-AtlasPath $database
Assert-AtlasPath $files
if (Test-Path -LiteralPath $previews) { Assert-AtlasPath $previews }

$query = @'
const {DatabaseSync} = require('node:sqlite')
const db = new DatabaseSync(process.argv[1], {readOnly: true})
try {
  const maps = db.prepare(`SELECT DISTINCT json_extract(i.value,'$.file') AS file
    FROM entries e, json_each(e.contents,'$.images') i
    WHERE e.deleted=0 AND json_extract(e.contents,'$.kind')='mapa'`)
  for(const {file} of maps.iterate()){
    if(typeof file==='string' && /^[a-f0-9]{64}\.(png|jpg|gif|webp)$/.test(file))console.log(file)
  }
} finally { db.close() }
'@
$images = @(node.exe --no-warnings -e $query -- $database)
if ($LASTEXITCODE -ne 0) { throw 'Nie udało się odczytać spisu map.' }

Add-Type -AssemblyName System.Drawing
[void][IO.Directory]::CreateDirectory($previews)
Assert-AtlasPath $previews
$created = 0
foreach ($name in $images) {
    if ($name -cnotmatch '\A[a-f0-9]{64}\.(png|jpg|gif|webp)\z') { continue }
    $source = Join-Path $files $name
    $target = Join-Path $previews ($name + '.jpg')
    if (Test-Path -LiteralPath $target) { continue }

    $image = $bitmap = $graphics = $null
    $temp = Join-Path $previews ([IO.Path]::GetRandomFileName())
    try {
        Assert-AtlasPath $source
        $image = [Drawing.Image]::FromFile($source)
        $width = [Math]::Min(680, $image.Width)
        $height = [Math]::Max(1, [int][Math]::Round($image.Height * $width / $image.Width))
        if ($height -gt 4096) { throw 'Zbyt wysoki obraz.' }
        $bitmap = [Drawing.Bitmap]::new($width, $height)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        $graphics.Clear([Drawing.Color]::White)
        $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.DrawImage($image, 0, 0, $width, $height)
        $bitmap.Save($temp, [Drawing.Imaging.ImageFormat]::Jpeg)
        [IO.File]::Move($temp, $target)
        $created++
    } catch {
        Write-Warning "Pominięto $name. $($_.Exception.Message)"
    } finally {
        if ($graphics) { $graphics.Dispose() }
        if ($bitmap) { $bitmap.Dispose() }
        if ($image) { $image.Dispose() }
        if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
    }
}
Write-Output "Utworzono miniatury dla $created z $($images.Count) plików map."
