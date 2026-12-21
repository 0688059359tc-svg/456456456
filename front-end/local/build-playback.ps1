param([Parameter(Mandatory=$true)][string]$Ffmpeg)
$ErrorActionPreference = 'Stop'
$scene = Join-Path $PSScriptRoot '../public/assets/scene'
$target = Join-Path $scene 'playback'
[IO.Directory]::CreateDirectory($target) | Out-Null
$clips = @(
    @{file='hall.mp4'; output='hall.mp4'; frames=420},
    @{file='Vampire_V13_Idle_240fps.webm'; output='idle.webm'; frames=247},
    @{file='frame.webm'; output='frame.webm'; frames=480},
    @{file='Vampire_V13_Bat_Manifest_240fps.webm'; output='appear.webm'},
    @{file='Vampire_V13_Nod_240fps.webm'; output='nod.webm'},
    @{file='Vampire_V13_Staff_Taps_240fps.webm'; output='staff.webm'}
)
foreach ($clip in $clips) {
    $alpha = $clip.file.EndsWith('.webm')
    $options = @('-hide_banner','-loglevel','error','-y')
    if ($alpha) { $options += @('-c:v','libvpx-vp9') }
    $options += @('-threads','4','-i',(Join-Path $scene $clip.file),'-an')
    if ($clip.frames) {
        # Bake the last eleven frames over the moving head, then wrap to frame 11.
        $tail = $clip.frames - 11
        $filter = "fps=60,split=3[main][tail][head];[main]trim=start_frame=11:end_frame=${tail},setpts=PTS-STARTPTS[body];[tail]trim=start_frame=${tail}:end_frame=$($clip.frames),setpts=PTS-STARTPTS[t];[head]trim=end_frame=11,setpts=PTS-STARTPTS[h];[t][h]blend=all_expr='A*(1-min(T*6,1))+B*min(T*6,1)':shortest=1[bridge];[body][bridge]concat=n=2:v=1:a=0[out]"
        $options += @('-filter_complex_threads','2','-filter_complex',$filter,'-map','[out]')
    } else { $options += @('-vf','fps=60') }
    if ($alpha) {
        $options += @('-c:v','libvpx-vp9','-pix_fmt','yuva420p','-crf','16','-b:v','0','-row-mt','1','-tile-columns','2','-cpu-used','6','-auto-alt-ref','0')
    } else {
        $options += @('-c:v','libx264','-pix_fmt','yuv420p','-crf','15','-preset','veryfast','-movflags','+faststart')
    }
    & $Ffmpeg @options -threads 4 -fps_mode cfr -r 60 (Join-Path $target $clip.output)
    if ($LASTEXITCODE -ne 0) { throw "Could not convert $($clip.file)" }
    Write-Output $clip.output
}
