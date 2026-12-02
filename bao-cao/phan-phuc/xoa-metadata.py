# Xóa metadata của một tệp docx, nội dung hiển thị giữ nguyên.
# Cách chạy: python -I xoa-metadata.py <docx vào> <docx ra>
# Xóa: thuộc tính tác giả, ngày giờ, thông tin máy, mã phiên sửa rsid, mẫu đính kèm, danh sách người sửa,
# chữ ẩn trong PNG, ngày giờ của từng mục trong zip. Bật cờ để Word không ghi lại thông tin cá nhân khi lưu.
import re
import struct
import sys
import zipfile
import zlib

sys.stdout.reconfigure(encoding="utf-8")
VAO, RA = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(VAO)
ten = z.namelist()
print("muc trong file:", [n for n in ten if not n.startswith(("word/media", "word/fonts", "word/theme"))])
for n in ("docProps/core.xml", "docProps/app.xml"):
    print(n, ":", re.sub(r"\sxmlns(:\w+)?=\"[^\"]+\"", "", z.read(n).decode("utf8"))[:700])
print("rels settings:", z.read("word/_rels/settings.xml.rels").decode("utf8")[:400] if "word/_rels/settings.xml.rels" in ten else None)
for n in ten:
    if n.startswith("customXml/item") and "Props" not in n and "rels" not in n:
        print(n, ":", z.read(n).decode("utf8", "replace")[:240])

XOA = {"docProps/custom.xml", "word/people.xml", "word/_rels/settings.xml.rels"}


def sach_png(b):
    if b[:8] != b"\x89PNG\r\n\x1a\n":
        return b, []
    ra, i, bo = [b[:8]], 8, []
    while i < len(b):
        n = struct.unpack(">I", b[i:i + 4])[0]
        loai = b[i + 4:i + 8]
        if loai in (b"tEXt", b"iTXt", b"zTXt", b"tIME", b"eXIf"):
            bo.append(loai.decode())
        else:
            ra.append(b[i:i + 12 + n])
        i += 12 + n
    return b"".join(ra), bo


def sach_xml(s):
    s = re.sub(r'\sw:rsid\w*="[0-9A-Fa-f]+"', "", s)
    s = re.sub(r'<w:rsid w:val="[0-9A-Fa-f]+"/>', "", s)
    return s


def trong_goc(s):
    m = re.search(r"<(cp:coreProperties|Properties)\b[^>]*>", s)
    return s[: m.end()] + f"</{m[1]}>"


with zipfile.ZipFile(RA, "w", zipfile.ZIP_DEFLATED) as ra:
    for it in z.infolist():
        if it.filename in XOA:
            print("bo muc:", it.filename)
            continue
        du = z.read(it.filename)
        if it.filename in ("docProps/core.xml", "docProps/app.xml"):
            du = trong_goc(du.decode("utf8")).encode("utf8")
        elif it.filename == "word/settings.xml":
            s = sach_xml(du.decode("utf8"))
            s = re.sub(r"<w:rsids>.*?</w:rsids>", "", s, flags=re.S)
            s = re.sub(r"<w:attachedTemplate [^>]*/>", "", s)
            co = "<w:removePersonalInformation/><w:removeDateAndTime/>"
            if "removePersonalInformation" not in s:
                m = re.search(r"<w:zoom [^>]*/>", s)
                s = s[: m.end()] + co + s[m.end():] if m else re.sub(r"(<w:settings\b[^>]*>)", r"\1" + co, s, count=1)
            du = s.encode("utf8")
        elif it.filename == "[Content_Types].xml":
            s = du.decode("utf8")
            for n in XOA:
                s = re.sub(r'<Override PartName="/%s"[^>]*/>' % re.escape(n), "", s)
            du = s.encode("utf8")
        elif it.filename == "word/_rels/document.xml.rels":
            du = re.sub(r'<Relationship [^>]*Target="people\.xml"[^>]*/>', "", du.decode("utf8")).encode("utf8")
        elif it.filename == "_rels/.rels":
            du = re.sub(r'<Relationship [^>]*Target="docProps/custom\.xml"[^>]*/>', "", du.decode("utf8")).encode("utf8")
        elif it.filename.startswith("word/") and it.filename.endswith(".xml"):
            du = sach_xml(du.decode("utf8")).encode("utf8")
        elif it.filename.startswith("word/media/") and it.filename.endswith(".png"):
            du, bo = sach_png(du)
            if bo:
                print("anh", it.filename, "bo", sorted(set(bo)))
        muc = zipfile.ZipInfo(it.filename, date_time=(1980, 1, 1, 0, 0, 0))
        muc.compress_type = zipfile.ZIP_DEFLATED
        ra.writestr(muc, du)
print("xong")
