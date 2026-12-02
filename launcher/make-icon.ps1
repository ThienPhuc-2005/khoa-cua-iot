# Sinh khoa-cua.ico: o khoa vang tren nen toi (cung ngon ngu voi icon tia set cua app IoT Hoc)
Add-Type -AssemblyName System.Drawing

$bmp = New-Object System.Drawing.Bitmap 48, 48
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::FromArgb(15, 21, 18))

$vang = [System.Drawing.Color]::FromArgb(245, 185, 68)
# Quai khoa: nua vong tron dau, net day
$but = New-Object System.Drawing.Pen ($vang, 4.5)
$g.DrawArc($but, 15, 7, 18, 20, 180, 180)
$g.DrawLine($but, 15, 17, 15, 23)
$g.DrawLine($but, 33, 17, 33, 23)
# Than khoa
$g.FillRectangle((New-Object System.Drawing.SolidBrush $vang), 10, 22, 28, 20)
# Lo khoa
$toi = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(15, 21, 18))
$g.FillEllipse($toi, 21, 27, 6, 6)
$g.FillRectangle($toi, 22.5, 31, 3, 6)
$g.Dispose()

$icon = [System.Drawing.Icon]::FromHandle($bmp.GetHicon())
$fs = [System.IO.File]::Create("$PSScriptRoot\khoa-cua.ico")
$icon.Save($fs)
$fs.Close()
Write-Host "Da tao $PSScriptRoot\khoa-cua.ico"
