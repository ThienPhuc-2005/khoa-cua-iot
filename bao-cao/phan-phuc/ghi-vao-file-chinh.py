# Thay từ chương "KẾT QUẢ ĐẠT ĐƯỢC" tới hết thân bài của file chính của nhóm bằng chuong-3-4-file-chinh.txt.
# Cách chạy: python -I ghi-vao-file-chinh.py <docx vào> <docx ra>
# Các chương trước và phần đầu file giữ nguyên từng byte. Ảnh không còn dùng được gỡ khỏi file.
# Cú pháp tệp chữ giống tao-ban-viet-lai.cjs, riêng "HINH: rId | docPr | cx | cy | chú thích" dùng lại ảnh có sẵn.
import os
import re
import sys
import zipfile
from xml.sax.saxutils import escape

VAO, RA = sys.argv[1], sys.argv[2]
CHU = os.path.join(os.path.dirname(os.path.abspath(__file__)), "chuong-3-4-file-chinh.txt")
RONG = 8505  # bề rộng vùng chữ của file chính, twip


def doan(chu):
    return f"<w:p><w:r><w:t>{escape(chu)}</w:t></w:r></w:p>"


def dau_de(chu, kieu, sang_trang=False):
    ngat = "<w:pageBreakBefore/>" if sang_trang else ""
    return f'<w:p><w:pPr><w:pStyle w:val="{kieu}"/>{ngat}</w:pPr><w:r><w:t>{escape(chu)}</w:t></w:r></w:p>'


def chu_thich(loai, chuong, so, chu, gioi_ban):
    giu = "<w:keepNext/>" if gioi_ban else ""
    so_chuong = (
        '<w:fldSimple w:instr=" STYLEREF 1 \\s "><w:r><w:rPr><w:noProof/></w:rPr>'
        f"<w:t>{chuong}</w:t></w:r></w:fldSimple>"
    )
    so_thu_tu = (
        f'<w:fldSimple w:instr=" SEQ {loai} \\* ARABIC \\s 1 "><w:r><w:rPr><w:noProof/></w:rPr>'
        f"<w:t>{so}</w:t></w:r></w:fldSimple>"
    )
    return (
        f'<w:p><w:pPr><w:pStyle w:val="Chuthich"/>{giu}</w:pPr>'
        f'<w:r><w:t xml:space="preserve">{loai} </w:t></w:r>{so_chuong}<w:r><w:t>.</w:t></w:r>{so_thu_tu}'
        f'<w:r><w:t>.</w:t></w:r><w:r><w:t xml:space="preserve"> {escape(chu)}</w:t></w:r></w:p>'
    )


def hinh(rid, doc_pr, cx, cy):
    return (
        '<w:p><w:pPr><w:keepNext/><w:spacing w:after="60" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/>'
        '<w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:noProof/></w:rPr><w:drawing>'
        f'<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/>'
        f'<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="{doc_pr}" name="Picture {doc_pr}"/>'
        '<wp:cNvGraphicFramePr><a:graphicFrameLocks '
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
        '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
        '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr>'
        '<pic:cNvPr id="0" name=""/><pic:cNvPicPr><a:picLocks noChangeAspect="1" noChangeArrowheads="1"/>'
        f'</pic:cNvPicPr></pic:nvPicPr><pic:blipFill><a:blip r:embed="{rid}"/><a:srcRect/><a:stretch><a:fillRect/>'
        '</a:stretch></pic:blipFill><pic:spPr bwMode="auto"><a:xfrm><a:off x="0" y="0"/>'
        f'<a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
        "</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"
    )


def o_bang(chu, rong, dau):
    nen = '<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>' if dau else ""
    dam = "<w:b/><w:bCs/>" if dau else ""
    le = (
        '<w:tcMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/>'
        '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>'
    )
    return (
        f'<w:tc><w:tcPr><w:tcW w:w="{rong}" w:type="dxa"/>{nen}{le}</w:tcPr><w:p><w:pPr>'
        '<w:spacing w:after="0" w:line="264" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr>'
        f'<w:r><w:rPr>{dam}<w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t>{escape(chu)}</w:t></w:r></w:p></w:tc>'
    )


def bang(dong):
    hang = [[o.strip() for o in d.strip().strip("|").split("|")] for d in dong]
    so_cot = len(hang[0])
    nang = [max(6, min(60, sum(len(h[c]) for h in hang) / len(hang))) for c in range(so_cot)]
    toi_thieu = [min(1600, max(len(t) for h in hang for t in h[c].split()) * 130 + 240) for c in range(so_cot)]
    du = RONG - sum(toi_thieu)
    rong = [toi_thieu[c] + round(du * nang[c] / sum(nang)) for c in range(so_cot)]
    rong[-1] += RONG - sum(rong)
    vien = "".join(
        f'<w:{c} w:val="single" w:sz="4" w:space="0" w:color="808080"/>'
        for c in ["top", "left", "bottom", "right", "insideH", "insideV"]
    )
    ra = (
        f'<w:tbl><w:tblPr><w:tblW w:w="{RONG}" w:type="dxa"/><w:tblBorders>{vien}</w:tblBorders>'
        '<w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" '
        'w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>'
        + "".join(f'<w:gridCol w:w="{r}"/>' for r in rong)
        + "</w:tblGrid>"
    )
    for i, h in enumerate(hang):
        tr = "<w:cantSplit/><w:tblHeader/>" if i == 0 else "<w:cantSplit/>"
        ra += f"<w:tr><w:trPr>{tr}</w:trPr>" + "".join(o_bang(o, r, i == 0) for o, r in zip(h, rong)) + "</w:tr>"
    return ra + "</w:tbl>"


GHI_CHU = (
    '<w:p><w:pPr><w:spacing w:before="60" w:after="200" w:line="264" w:lineRule="auto"/><w:ind w:firstLine="0"/>'
    '<w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:i/><w:iCs/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>'
    "<w:t>{}</w:t></w:r></w:p>"
)
CACH = '<w:p><w:pPr><w:spacing w:before="0" w:after="120"/></w:pPr></w:p>'

dongs = [d.strip() for d in open(CHU, encoding="utf8").read().splitlines()]
xml, chuong, so_bang, so_hinh, i = [], 2, 0, 0, 0
while i < len(dongs):
    d = dongs[i]
    i += 1
    if not d:
        continue
    if d.startswith("## "):
        xml.append(dau_de(d[3:], "u2"))
    elif d.startswith("# "):
        chuong += 1
        so_bang = so_hinh = 0
        xml.append(dau_de(d[2:], "u1", sang_trang=chuong > 3))
    elif d.startswith("BANG: "):
        so_bang += 1
        xml.append(chu_thich("Bảng", chuong, so_bang, d[6:], True))
        dong_bang = []
        while i < len(dongs) and dongs[i].startswith("|"):
            dong_bang.append(dongs[i])
            i += 1
        xml.append(bang(dong_bang))
        if i < len(dongs) and dongs[i].startswith("NGUON: "):
            xml.append(GHI_CHU.format(escape(dongs[i][7:])))
            i += 1
        else:
            xml.append(CACH)
    elif d.startswith("HINH: "):
        so_hinh += 1
        rid, doc_pr, cx, cy, chu = [s.strip() for s in d[6:].split("|")]
        xml.append(hinh(rid, doc_pr, cx, cy))
        xml.append(chu_thich("Hình", chuong, so_hinh, chu, False))
    else:
        xml.append(doan(d))

z = zipfile.ZipFile(VAO)
goc = z.read("word/document.xml").decode("utf8")
vi_tri = goc.find("KẾT QUẢ ĐẠT ĐƯỢC")
dau = max(goc.rfind("<w:p ", 0, vi_tri), goc.rfind("<w:p>", 0, vi_tri))
cuoi = goc.rfind("<w:sectPr")
if vi_tri < 0 or goc.count("KẾT QUẢ ĐẠT ĐƯỢC") != 1:
    sys.exit("Không tìm được đúng một tiêu đề chương KẾT QUẢ ĐẠT ĐƯỢC")
moi = goc[:dau] + "".join(xml) + goc[cuoi:]

quan_he = z.read("word/_rels/document.xml.rels").decode("utf8")
dang_dung = set(re.findall(r'r:embed="(rId\d+)"', moi))
bo = {}
for m in re.finditer(r'<Relationship [^>]*?/>', quan_he):
    rid = re.search(r'Id="(rId\d+)"', m[0])[1]
    dich = re.search(r'Target="(media/[^"]+)"', m[0])
    if dich and rid not in dang_dung:
        bo["word/" + dich[1]] = m[0]
for chuoi in bo.values():
    quan_he = quan_he.replace(chuoi, "")

with zipfile.ZipFile(RA, "w", zipfile.ZIP_DEFLATED) as ra:
    for muc in z.infolist():
        if muc.filename in bo:
            continue
        du_lieu = z.read(muc.filename)
        if muc.filename == "word/document.xml":
            du_lieu = moi.encode("utf8")
        elif muc.filename == "word/_rels/document.xml.rels":
            du_lieu = quan_he.encode("utf8")
        ra.writestr(muc, du_lieu)
print(f"ok: {RA}, bo {len(bo)} anh, {cuoi - dau} -> {len(''.join(xml))} ky tu XML")
