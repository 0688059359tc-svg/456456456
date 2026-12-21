# Requires PowerShell 7. Imports only the supplied Night With Vampiress packages.
param([string]$SourceDirectory = (Join-Path $env:USERPROFILE 'Downloads'))

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$assets = Join-Path (Split-Path $PSScriptRoot) 'assets'
$fxRoot = Join-Path $assets 'gameplay-fx'
$reserve = Join-Path $assets 'bonus-win-ui'
$edges = @('In','Idle','Out' | ForEach-Object { "01_Board/NWV_Spin_Blood_Edges_$($_)_Alpha.webm" })
$gameplay = @(
    foreach ($folder in '02_Column_Anticipation','03_Scatter_Win_Cell') {
        'In.webm','Idle.webm','Out.webm','Neutral.png' | ForEach-Object { "$folder/$_" }
    }
    'Blood_Contact_Pool.webm','Blood_Pool_In.webm','Blood_Pool_Idle.webm','Blood_Pool_Out.webm','Blood_Radial_Impact.webm' |
        ForEach-Object { "04_Contact_and_Impact/$_" }
)
$win = @(
    'README.md','preview.js','preview.html','win.css','win-motion.mjs','test-motion.mjs',
    'Night_with_Vampires_Win_UI_Preview.png','assets/tiers.json','assets/NocturneDisplay.ttf'
    foreach ($tier in 'impressive','big','super','mega','epic') {
        foreach ($part in 'title','glow','plate') {
            "assets/$tier-$part.png"
            "assets/$tier-$part.svg"
        }
    }
)

function Import-NightArchive($name,$destination,$required,$notes=@{}) {
    $path = Join-Path $SourceDirectory $name
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) {
        Write-Warning "Missing $path"
        return
    }
    $archive = [IO.Compression.ZipFile]::OpenRead($path)
    try {
        $checksums = @{}
        $list = $archive.GetEntry('SHA256SUMS.txt')
        if ($null -ne $list) {
            $reader = [IO.StreamReader]::new($list.Open())
            try {
                foreach ($line in ($reader.ReadToEnd() -split '\r?\n')) {
                    if ($line -match '^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$') {
                        $checksums[$Matches[2] -replace '^\./',''] = $Matches[1]
                    }
                }
            } finally { $reader.Dispose() }
        }
        foreach ($file in $required) {
            $entry = $archive.GetEntry($file)
            if ($null -eq $entry -or $entry.Length -eq 0) { throw "Missing asset $file in $name" }
            if ($checksums.ContainsKey($file)) {
                $stream = $entry.Open()
                try { $actual = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)) }
                finally { $stream.Dispose() }
                if ($actual -ine $checksums[$file]) { throw "Invalid SHA-256 for $file in $name" }
            }
        }
        foreach ($file in @($required)+@($notes.Keys)) {
            $entry = $archive.GetEntry($file)
            if ($null -eq $entry) { continue }
            $relative = if ($notes.ContainsKey($file)) { $notes[$file] } else { $file }
            $target = Join-Path $destination $relative
            [IO.Directory]::CreateDirectory((Split-Path $target)) > $null
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$target,$true)
        }
        Write-Host "Imported $name"
    } finally { $archive.Dispose() }
}

Import-NightArchive 'Night_with_Vampires_Spin_Edges_Vertical_Patch.zip' $fxRoot $edges @{
    'README_RU.md'='01_Board/README_RU.md'; 'SHA256SUMS.txt'='01_Board/SHA256SUMS.txt'
}
Import-NightArchive 'Night_with_Vampires_Blood_FX_Gameplay.zip' $fxRoot $gameplay @{
    'README_RU.md'='README_RU.md'; 'SCATTER_README_RU.md'='SCATTER_README_RU.md';
    'SHA256SUMS.txt'='SHA256SUMS.txt'; 'preview/Contact_And_Impact.png'='preview/Contact_And_Impact.png'
}
Import-NightArchive 'Night_with_Vampires_Win_UI.zip' $reserve $win

$installed = @(@($edges)+@($gameplay) | Where-Object { Test-Path -LiteralPath (Join-Path $fxRoot $_) -PathType Leaf })
if ($installed.Count) {
    @{files=$installed} | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $fxRoot 'installed.json') -Encoding utf8
}
