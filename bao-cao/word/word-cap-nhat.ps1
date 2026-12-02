param([string]$Vao, [string]$Ra, [string]$Pdf = "")
# Mở docx bằng Word ẨN (không hiện cửa sổ), cập nhật mục lục + danh mục hình/bảng, lưu docx, xuất PDF.
# Không đụng Word của người dùng: nếu WINWORD đang chạy thì dừng ngay.
$ErrorActionPreference = 'Stop'
$truoc = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
if ($truoc.Count -gt 0) { Write-Output "WINWORD dang chay (pid $($truoc -join ',')) - dung, khong dung vao Word cua nguoi dung"; exit 2 }
# Đường dẫn chuẩn hóa (không còn ".." hay "/" lẫn "\"): ExportAsFixedFormat từng báo "tệp chỉ đọc" với đường dẫn có ".."
$Vao = [IO.Path]::GetFullPath($Vao)
$Ra = [IO.Path]::GetFullPath($Ra)
if ($Pdf -ne "") { $Pdf = [IO.Path]::GetFullPath($Pdf) }
$w = New-Object -ComObject Word.Application
$d = $null
try {
  $w.Visible = $false
  $w.DisplayAlerts = 0
  $w.ScreenUpdating = $false
  $w.Options.CheckSpellingAsYouType = $false
  $w.Options.CheckGrammarAsYouType = $false
  $d = $w.Documents.Open($Vao, $false, $false, $false)
  [void]$d.Fields.Update()
  foreach ($t in $d.TablesOfContents) { [void]$t.Update() }
  foreach ($t in $d.TablesOfFigures) { [void]$t.Update() }
  $d.Repaginate()
  foreach ($t in $d.TablesOfContents) { [void]$t.UpdatePageNumbers() }
  foreach ($t in $d.TablesOfFigures) { [void]$t.UpdatePageNumbers() }
  $n = $d.ComputeStatistics(2)
  Write-Output "so trang: $n; TOC: $($d.TablesOfContents.Count); TOF: $($d.TablesOfFigures.Count); hinh inline: $($d.InlineShapes.Count); bang: $($d.Tables.Count)"
  $d.SaveAs2($Ra, 16)
  if ($Pdf -ne "") {
    # OpenAfterExport = false: không mở trình xem PDF
    $d.ExportAsFixedFormat($Pdf, 17, $false, 0, 0, 0, 0, 0, $true, $true, 1, $true, $true, $false)
    Write-Output "da xuat PDF: $Pdf"
  }
  $d.Close($false)
  $d = $null
} finally {
  # Lỗi giữa chừng vẫn đóng tài liệu rồi thoát Word ẩn (không để lại tiến trình WINWORD mồ côi)
  if ($d -ne $null) { try { $d.Close($false) } catch {} }
  if ($w.Documents.Count -eq 0) { $w.Quit() }
  [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($w)
}

# Word ghi "người sửa cuối" (cp:lastModifiedBy) bằng tên tài khoản Office của máy -> tên thật của một người lọt vào
# tệp nộp. Không đổi Application.UserName (đó là cài đặt của người dùng); sửa thẳng docProps/core.xml sau khi Word
# đã đóng tệp, cho trùng tên tác giả nhóm (dc:creator do build.js đặt).
$TEN_NHOM = 'Nh' + [char]0x00F3 + 'm 3 ' + [char]0x2014 + ' IT4735'  # "Nhóm 3 — IT4735", viết bằng mã ký tự để không phụ thuộc bảng mã của tệp .ps1
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($Ra, [System.IO.Compression.ZipArchiveMode]::Update)
try {
  $muc = $zip.GetEntry('docProps/core.xml')
  $doc = New-Object System.IO.StreamReader($muc.Open(), [System.Text.Encoding]::UTF8)
  $xml = $doc.ReadToEnd()
  $doc.Close()
  $moi = [regex]::Replace($xml, '<cp:lastModifiedBy>[^<]*</cp:lastModifiedBy>', "<cp:lastModifiedBy>$TEN_NHOM</cp:lastModifiedBy>")
  if ($moi -notmatch '<cp:lastModifiedBy>') { $moi = $moi.Replace('</cp:coreProperties>', "<cp:lastModifiedBy>$TEN_NHOM</cp:lastModifiedBy></cp:coreProperties>") }
  $muc.Delete()
  $muc = $zip.CreateEntry('docProps/core.xml')
  $ghi = New-Object System.IO.StreamWriter($muc.Open(), (New-Object System.Text.UTF8Encoding($false)))
  $ghi.Write($moi)
  $ghi.Close()
  Write-Output "da dat nguoi sua cuoi = ten nhom (docProps/core.xml)"
} finally {
  $zip.Dispose()
}
