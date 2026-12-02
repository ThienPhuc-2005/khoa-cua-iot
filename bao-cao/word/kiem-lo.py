# Kiểm báo cáo không chứa bí mật thật: so chữ trong docx (+ pdf text nếu có) với mật khẩu MQTT, K_goc,
# mật khẩu web thử. CHỈ in đúng/sai và số lượng mẫu, không in giá trị nào.
import json, re, sys, zipfile, hmac, hashlib, os

# Chạy: python kiem-lo.py <tệp.docx> [<tệp.txt của pdftotext> ...]   — mã thoát 1 nếu có chữ trùng bí mật
BM = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "bi-mat")
mau = []
with open(os.path.join(BM, "tai-khoan.json"), encoding="utf-8") as f:
    tk = json.load(f)
for ten, v in tk.get("tai_khoan", {}).items():
    if isinstance(v, dict) and v.get("mat_khau"):
        mau.append(("mk-mqtt-" + ten, v["mat_khau"]))
with open(os.path.join(BM, "khoa-hmac.txt"), encoding="utf-8-sig") as f:
    goc = f.read().strip()
mau.append(("k-goc", goc))
nha = tk.get("nha", "nhom3-a7f2")
for cua in ("cua-chinh", "cua-sau", "cua-gia"):
    kc = hmac.new(bytes.fromhex(goc), f"cua|{nha}|{cua}".encode(), hashlib.sha256).digest()
    mau.append(("k-cua-" + cua, kc.hex()))
    mau.append(("k-cua-c-" + cua, ", ".join("0x%02x" % b for b in kc[:4])))
p = os.path.join(BM, "mat-khau-web-thu.txt")
if os.path.exists(p):
    for i, d in enumerate(open(p, encoding="utf-8").read().splitlines()):
        if d.strip():
            mau.append(("mk-web-%d" % i, d.strip()))
mau += [("dau-mqtt", "MQTT_MAT_KHAU"), ("dau-kcua", "K_CUA[32]"), ("dau-pk", "PRIVATE KEY")]

def chu_docx(duong):
    z = zipfile.ZipFile(duong)
    t = []
    for n in z.namelist():
        if n.endswith(".xml"):
            x = z.read(n).decode("utf-8", "ignore")
            t.append(re.sub(r"<[^>]+>", "", x))
    return "\n".join(t)

nguon = {}
for duong in sys.argv[1:]:
    if duong.endswith(".docx"):
        nguon[duong] = chu_docx(duong)
    else:
        nguon[duong] = open(duong, encoding="utf-8", errors="ignore").read()
loi = 0
for duong, t in nguon.items():
    trung = [ten for ten, gt in mau if gt and gt in t]
    loi += len(trung)
    print(os.path.basename(duong), ": so mau", len(mau), "- trung:", trung if trung else "khong")
sys.exit(1 if loi else 0)
