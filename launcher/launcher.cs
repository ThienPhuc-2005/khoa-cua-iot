// Khoa-Cua.exe - MOT icon cho do an khoa cua van tay + RFID. Bam dup la xong, khong go lenh.
//   1. Chay an trong WSL, lan luot (launcher\bat-nen.sh): docker start velxio -> broker\chay-broker.sh
//      (broker MQTT TLS) -> wokwi\cho-nhung-velxio.sh (cho Velxio san sang, cho phep app nhung Velxio).
//   2. Cung luc: dashboard thieu node_modules -> npm install; code moi hon dist\ -> npm run build;
//      roi chay "npm run preview" (cong 5320, kem may ghi nhat ky). Tat ca an, khong cua so den.
//   3. Cho :5320 song -> mo dashboard thanh cua so app (Chrome, khong co thi Edge; goi bang DUONG DAN DAY DU
//      vi HKCU App Paths "chrome" tren may nay tro sang GPM Chromium).
//   Trong luc do hien o nho "Dang bat..." co tien do tung buoc; o tu dong khi Velxio + broker xong.
//   Canh bao (thieu .wslconfig, build loi -> chay ban cu, exe cu hon launcher.cs) hien NGAY sau khi mo app;
//   loi phan WSL hien khi WSL xong. Bam X sau khi mo app chi AN o: loi WSL ve sau van bao.
//   May chua dat %USERPROFILE%\.wslconfig (instanceIdleTimeout=-1, vmIdleTimeout=-1) thi canh bao: launcher
//   thoat la khong con phien wsl.exe nao, WSL tu tat va keo Velxio + broker chet theo.
// Tham so cu (icon cu con ghim taskbar van chay):  velxio -> URL #mo-phong,  gia -> URL #thiet-bi-gia.
//   Giao dien chua doc location.hash (nhanh D lam tab) nen hien chi mo trang mac dinh; doi ten tab thi sua o day.
// Tat het: khoa-cua\tat-khoa-cua.bat. Nhat ky tung buoc: %TEMP%\khoa-cua\*.log
// C# 5 (csc 4.8 co san cua Windows): khong dung $"", ?., nameof, than ham =>, tuple, khoi tao thuoc tinh tu dong.
// Build lai: khoa-cua\launcher\build.bat. Moi chuoi deu ASCII (khong dau) de khong phu thuoc codepage.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

static class Program
{
    const string GocUrl = "http://localhost:5320/";
    const string Ten = "Khoa Cua";
    const int GiayChoWsl = 480;          // tong thoi gian cho phan WSL (lan dau sau khi bat may Velxio mat 1-2 phut)
    const int GiayChoServer = 60;        // tu luc chay "npm run preview" toi khi :5320 tra loi
    const int GiayBuild = 300;
    const int GiayCai = 600;
    const int GiayChoVelxioTruocKhiMo = 10;  // dashboard xong truoc thi cho Velxio them toi da chung nay roi mo app
    const int GiayChoBanKhac = 300;      // bam dup lan 2 trong luc lan 1 dang bat

    static string goc;          // thu muc khoa-cua (noi dat exe)
    static string thuMucDash;
    static string thuMucLog;
    static string logWsl;

    // Trang thai dung chung giua luong lam viec va o tien do (khoa bang "khoa")
    static readonly object khoa = new object();
    static string trangDash = "cho...";
    static DateTime lucDash = DateTime.Now;
    static bool demGiayDash;
    static Process wsl;         // null = khong chay duoc WSL (ly do o loiBatWsl)
    static string loiBatWsl;
    static bool banKhac;        // lan bam dup thu 2 trong luc lan 1 dang bat: khong tu chay WSL
    static DateTime lucWsl = DateTime.Now;
    static string trinhDaMo;    // null = chua mo cua so app
    static readonly List<string> canhBao = new List<string>();

    static OTienDo o;

    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        goc = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        thuMucDash = Path.Combine(goc, "dashboard");
        thuMucLog = Path.Combine(Path.GetTempPath(), "khoa-cua");

        string tab = "";
        if (args.Length > 0)
        {
            string a = args[0].Trim().ToLowerInvariant();
            if (a == "velxio") tab = "#mo-phong";
            else if (a == "gia") tab = "#thiet-bi-gia";
        }
        string url = GocUrl + tab;

        if (!File.Exists(Path.Combine(thuMucDash, "package.json")))
        {
            HienHop("Khong thay " + Path.Combine(thuMucDash, "package.json") + "\n\n"
                + "Khoa-Cua.exe phai nam trong thu muc khoa-cua (canh thu muc dashboard).", MessageBoxIcon.Error);
            return;
        }
        try { Directory.CreateDirectory(thuMucLog); }
        catch { thuMucLog = Path.GetTempPath(); }

        bool laBanDau;
        Mutex mutex = new Mutex(true, "Local\\KhoaCuaLauncher", out laBanDau);
        try
        {
            o = new OTienDo();
            o.NoiDung = NoiDungO;
            ThreadStart viec;
            if (laBanDau) viec = delegate { LamViec(url); };
            else viec = delegate { ChoBanKhac(url, mutex); };
            Thread t = new Thread(viec);
            t.IsBackground = true;
            o.Shown += delegate { t.Start(); };
            Application.Run(o);
        }
        finally
        {
            if (laBanDau) mutex.ReleaseMutex();
            mutex.Close();
        }
    }

    // ================= Luong lam viec =================

    static void LamViec(string url)
    {
        try
        {
            BatWsl();
            string exeCu = KiemExeCu();
            if (exeCu != null) lock (khoa) { canhBao.Add(exeCu); }

            if (Song(GocUrl))
            {
                DatDash(CanBuild() ? "da chay san (ban build cu; muon build lai: tat-khoa-cua.bat roi mo)"
                                   : "da chay san", false);
            }
            else if (!BatDashboard())
            {
                Dong();
                return;
            }

            // May da am thi WSL xong trong vai giay: cho them chut de tab Mo phong co Velxio ngay khi mo
            DateTime han = DateTime.Now.AddSeconds(GiayChoVelxioTruocKhiMo);
            while (WslDangChay() && DateTime.Now < han) Thread.Sleep(250);

            string trinh = MoCuaSoApp(url);
            lock (khoa) { trinhDaMo = trinh; }
            o.DaMoApp();
            // Hien ngay, khong doi WSL xong (co the toi 8 phut): nguoi dung can biet som (.wslconfig, ban build cu)
            HienCanhBaoDangCho();

            DateTime hanWsl = lucWsl.AddSeconds(GiayChoWsl);
            while (WslDangChay() && DateTime.Now < hanWsl) Thread.Sleep(300);

            string loiWsl = KetLuanWsl();
            if (loiWsl != null) lock (khoa) { canhBao.Add(loiWsl); }
            HienCanhBaoDangCho();
        }
        catch (Exception e)
        {
            HienHop("Loi khong luong truoc: " + e.Message, MessageBoxIcon.Error);
        }
        Dong();
    }

    // Lay het canh bao dang cho (roi xoa, de khong hien lai lan sau) va hien mot hop neu co
    static void HienCanhBaoDangCho()
    {
        string tongHop;
        lock (khoa)
        {
            tongHop = string.Join("\n\n", canhBao.ToArray());
            canhBao.Clear();
        }
        if (tongHop.Length > 0) HienHop("App da mo, nhung:\n\n" + tongHop, MessageBoxIcon.Warning);
    }

    // Exe build tu launcher.cs cu hon ban hien tai (vd vua git pull ma chua build lai): canh bao.
    // Khoa-Cua.exe bi .gitignore nen git pull khong cap nhat no; csc ghi exe SAU khi doc launcher.cs.
    static string KiemExeCu()
    {
        try
        {
            string cs = Path.Combine(goc, "launcher\\launcher.cs");
            if (!File.Exists(cs)) return null;
            if (File.GetLastWriteTimeUtc(cs) <= File.GetLastWriteTimeUtc(Application.ExecutablePath).AddSeconds(2))
                return null;
            return "Khoa-Cua.exe cu hon launcher\\launcher.cs (vd vua git pull) -> dang chay launcher CU.\n"
                + "Dong het cua so Khoa Cua roi chay khoa-cua\\tao-shortcut.bat (build lai exe, don icon cu).";
        }
        catch { return null; }
    }

    // Bam dup lan 2 trong luc lan 1 con dang bat: cho server len roi mo them mot cua so.
    // Lan 1 thoat (nha mutex) ma server van chua len = lan 1 da bao loi roi: dung luon, khong cho het 300 s.
    static void ChoBanKhac(string url, Mutex mutex)
    {
        try
        {
            banKhac = true;
            DatDash("dang duoc bat o cua so Khoa Cua khac, cho...", true);
            DateTime han = DateTime.Now.AddSeconds(GiayChoBanKhac);
            while (DateTime.Now < han)
            {
                if (Song(GocUrl))
                {
                    string trinh = MoCuaSoApp(url);
                    lock (khoa) { trinhDaMo = trinh; }
                    Dong();
                    return;
                }
                if (LayDuocMutex(mutex))
                {
                    // Mutex gan voi luong: nha ngay tren chinh luong nay
                    mutex.ReleaseMutex();
                    if (Song(GocUrl))
                    {
                        string trinh = MoCuaSoApp(url);
                        lock (khoa) { trinhDaMo = trinh; }
                    }
                    else
                    {
                        HienHop("Cua so Khoa Cua kia da dung ma dashboard chua len (xem hop loi cua no).\n\n"
                            + "Sua loi do roi bam dup lai icon Khoa Cua. Nhat ky: " + thuMucLog, MessageBoxIcon.Warning);
                    }
                    Dong();
                    return;
                }
                Thread.Sleep(500);
            }
            HienHop("Cho " + GiayChoBanKhac + " giay ma dashboard chua len. Xem o Khoa Cua con lai.", MessageBoxIcon.Error);
        }
        catch (Exception e)
        {
            HienHop("Loi khong luong truoc: " + e.Message, MessageBoxIcon.Error);
        }
        Dong();
    }

    // true = luong nay vua giu mutex (ke ca khi lan kia chet ma khong nha: AbandonedMutexException)
    static bool LayDuocMutex(Mutex m)
    {
        try { return m.WaitOne(0); }
        catch (AbandonedMutexException) { return true; }
    }

    // ================= WSL: Velxio + nhung + broker =================

    static void BatWsl()
    {
        lucWsl = DateTime.Now;
        string exe = TimWsl();
        if (exe == null)
        {
            loiBatWsl = "Khong thay wsl.exe (may chua cai WSL) - Velxio va broker MQTT khong bat duoc.";
            return;
        }
        string loiCauHinh = KiemWslConfig(Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".wslconfig"));
        if (loiCauHinh != null) lock (khoa) { canhBao.Add(loiCauHinh); }
        logWsl = FileLogTrong("wsl");
        // launcher\bat-nen.sh = "docker start velxio; bash broker/chay-broker.sh; bash wokwi/cho-nhung-velxio.sh"
        // kem cho Docker daemon va moc tien do. Viet thanh file de khoi long nhieu lop nhay (cmd -> wsl -> bash).
        string lenh = "\"" + exe + "\" -d Ubuntu --cd \"" + goc + "\" -- bash launcher/bat-nen.sh";
        wsl = ChayAn(lenh, goc, logWsl);
        if (wsl == null) loiBatWsl = "Khong chay duoc wsl.exe.";
    }

    // Phan WSL chi la mot wsl.exe tam, thoat ngay khi xong; server dashboard chay phia Windows. Khi khong con phien
    // wsl.exe nao, WSL mac dinh tu tat Ubuntu sau vai giay va tat may ao sau ~1 phut -> Velxio + broker chet theo,
    // khong ai bao. Can %USERPROFILE%\.wslconfig: [general] instanceIdleTimeout=-1 va [wsl2] vmIdleTimeout=-1.
    // Tra ve canh bao (null = da dat dung). Khong tu sua file: do la cau hinh WSL cua ca may.
    static string KiemWslConfig(string tep)
    {
        bool coInstance = false, coVm = false;
        string muc = "";
        foreach (string dongGoc in DocDong(tep))
        {
            string d = dongGoc;
            int thang = d.IndexOf('#');
            if (thang >= 0) d = d.Substring(0, thang);
            d = d.Trim();
            if (d.Length == 0 || d.StartsWith(";")) continue;
            if (d.StartsWith("[") && d.EndsWith("]"))
            {
                muc = d.Substring(1, d.Length - 2).Trim().ToLowerInvariant();
                continue;
            }
            int bang = d.IndexOf('=');
            if (bang < 0) continue;
            string khoaIni = d.Substring(0, bang).Trim().ToLowerInvariant();
            string giaTri = d.Substring(bang + 1).Trim().Trim('"');
            int so;
            bool khongTat = int.TryParse(giaTri, out so) && so < 0;
            if (muc == "general" && khoaIni == "instanceidletimeout") coInstance = khongTat;
            else if (muc == "wsl2" && khoaIni == "vmidletimeout") coVm = khongTat;
        }
        if (coInstance && coVm) return null;
        return "WSL se tu tat sau khi launcher xong (khong con cua so wsl nao) -> Velxio va broker MQTT dung theo,\n"
            + "tab Mo phong hong va dashboard mat ket noi ma khong bao loi.\n"
            + "Sua MOT lan cho ca may: tao (hoac them vao) file " + tep + "\n"
            + "    [general]\n    instanceIdleTimeout=-1\n    [wsl2]\n    vmIdleTimeout=-1\n"
            + "roi chay \"wsl --shutdown\" va mo lai Khoa-Cua.exe. Xem launcher\\README.md, muc May moi.";
    }

    static string TimWsl()
    {
        string[] ung = {
            Path.Combine(Environment.SystemDirectory, "wsl.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Sysnative\\wsl.exe"),
        };
        foreach (string p in ung) if (File.Exists(p)) return p;
        return null;
    }

    static bool WslDangChay()
    {
        return wsl != null && !wsl.HasExited;
    }

    class TinhHinhWsl
    {
        public string BuocDangChay;
        public List<string> Hong = new List<string>();
        public bool Xong;
        public int SoHong;      // so o moc "@@ xong N"
    }

    static TinhHinhWsl DocLogWsl()
    {
        TinhHinhWsl t = new TinhHinhWsl();
        foreach (string dong in DocDong(logWsl))
        {
            // Tim moc o bat ky dau dong (phong khi dong truoc khong xuong dong)
            int vt = dong.LastIndexOf("@@ ");
            if (vt < 0) continue;
            string[] p = dong.Substring(vt + 3).Trim().Split(' ');
            if (p[0] == "buoc" && p.Length > 1) t.BuocDangChay = p[1];
            else if (p[0] == "ket-qua" && p.Length > 2)
            {
                if (p[2] != "0") t.Hong.Add(p[1]);
                t.BuocDangChay = null;
            }
            else if (p[0] == "xong")
            {
                t.Xong = true;
                int n;
                if (p.Length > 1 && int.TryParse(p[1], out n)) t.SoHong = n;
            }
        }
        return t;
    }

    // On = co moc xong, khong buoc nao hong, va bat-nen.sh thoat ma 0 (no thoat 1 khi co buoc hong)
    static bool WslOn(TinhHinhWsl t)
    {
        return t.Xong && t.Hong.Count == 0 && t.SoHong == 0 && wsl.ExitCode == 0;
    }

    static string TenBuoc(string buoc)
    {
        switch (buoc)
        {
            case "docker": return "cho Docker trong WSL";
            case "velxio": return "bat container Velxio";
            case "nhung": return "cho Velxio khoi dong + cho phep nhung";
            case "broker": return "bat broker MQTT";
            default: return buoc;
        }
    }

    static string HauQua(string buoc)
    {
        switch (buoc)
        {
            case "docker": return "Docker trong WSL khong chay (thu trong WSL: sudo service docker start)";
            case "velxio": return "khong bat duoc container Velxio";
            case "nhung": return "Velxio chua san sang / chua cho nhung -> tab Mo phong co the trang (thu lai sau 1 phut)";
            case "broker": return "broker MQTT loi -> dashboard khong nhan duoc tin tu cua";
            default: return buoc + " loi";
        }
    }

    static string TrangThaiWsl()
    {
        if (banKhac) return "do cua so Khoa Cua kia lo";
        if (wsl == null) return loiBatWsl ?? "chuan bi...";
        TinhHinhWsl t = DocLogWsl();
        int giay = (int)(DateTime.Now - lucWsl).TotalSeconds;
        if (!wsl.HasExited)
        {
            string ten = t.BuocDangChay != null ? TenBuoc(t.BuocDangChay) : "khoi dong WSL";
            return ten + " (" + giay + " s)";
        }
        if (WslOn(t)) return "xong";
        if (t.Hong.Count > 0) return "LOI: " + string.Join(", ", t.Hong.ToArray());
        return "LOI (WSL thoat ma " + wsl.ExitCode + ")";
    }

    static string KetLuanWsl()
    {
        if (wsl == null) return loiBatWsl;
        if (!wsl.HasExited)
            return "Velxio + broker chua xong sau " + (GiayChoWsl / 60) + " phut (van chay ngam).\nNhat ky: " + logWsl;
        TinhHinhWsl t = DocLogWsl();
        if (WslOn(t)) return null;
        StringBuilder sb = new StringBuilder("Phan chay trong WSL co loi:\n");
        if (t.Hong.Count == 0) sb.Append("- WSL thoat ma " + wsl.ExitCode + " (WSL / Ubuntu co chay khong?)\n");
        foreach (string b in t.Hong) sb.Append("- " + HauQua(b) + "\n");
        sb.Append("\n" + DuoiLog(logWsl, 6) + "\n\nNhat ky: " + logWsl);
        return sb.ToString();
    }

    // ================= Dashboard =================

    static bool BatDashboard()
    {
        string nm = Path.Combine(thuMucDash, "node_modules");
        bool coNm = Directory.Exists(nm);
        if (!coNm || LockMoiHon())
        {
            DatDash(coNm ? "cai lai thu vien (package-lock.json vua doi, can mang)"
                         : "cai thu vien lan dau (CAN MANG INTERNET, 1-3 phut)", true);
            string log = FileLogTrong("npm-install");
            int ma = ChayCho("npm install --no-audit --no-fund", thuMucDash, log, GiayCai);
            if (ma != 0)
            {
                if (!coNm)
                {
                    HienHop(LoiNpm(ma, "Cai thu vien dashboard (npm install) that bai.\n"
                        + "Lan dau can MANG INTERNET: kiem tra mang (tat VPN neu dang bat) roi mo lai.", log),
                        MessageBoxIcon.Error);
                    return false;
                }
                lock (khoa) { canhBao.Add("npm install loi, dang dung thu vien cu (co the can mang). Nhat ky: " + log); }
            }
        }

        string dist = Path.Combine(thuMucDash, "dist\\index.html");
        if (CanBuild())
        {
            DatDash("build dashboard (code moi hon ban build)", true);
            string log = FileLogTrong("build");
            int ma = ChayCho("npm run build", thuMucDash, log, GiayBuild);
            if (ma != 0)
            {
                if (!File.Exists(dist))
                {
                    HienHop(LoiNpm(ma, "Build dashboard loi va chua co ban build nao de chay.", log), MessageBoxIcon.Error);
                    return false;
                }
                lock (khoa)
                {
                    canhBao.Add("Build dashboard LOI (thuong do code dang sua do) -> dang chay ban build CU.\n"
                        + DuoiLog(log, 6) + "\nNhat ky: " + log);
                }
            }
        }

        string logPv = FileLogTrong("preview");
        string lenh = CoScriptPreview() ? "npm run preview" : "npx --no-install vite preview";
        DatDash("bat server: " + lenh + " (cong 5320)", true);
        Process pv = ChayAn(lenh, thuMucDash, logPv);
        if (pv == null)
        {
            HienHop("Khong chay duoc cmd.exe de bat server dashboard.", MessageBoxIcon.Error);
            return false;
        }
        DateTime han = DateTime.Now.AddSeconds(GiayChoServer);
        while (DateTime.Now < han)
        {
            if (Song(GocUrl))
            {
                DatDash("dang chay (cong 5320)", false);
                return true;
            }
            if (pv.HasExited && !Song(GocUrl))
            {
                HienHop(LoiNpm(pv.ExitCode, "Server dashboard dung ngay sau khi bat.", logPv), MessageBoxIcon.Error);
                return false;
            }
            Thread.Sleep(400);
        }
        HienHop("Server dashboard khong len sau " + GiayChoServer + " giay.\n\n" + DuoiLog(logPv, 8)
            + "\n\nNhat ky: " + logPv, MessageBoxIcon.Error);
        return false;
    }

    // Can build khi file moi nhat trong src\, may-chu\, public\, vite.config.ts, index.html, package.json
    // moi hon dist\index.html (hoac chua co dist).
    static bool CanBuild()
    {
        string dist = Path.Combine(thuMucDash, "dist\\index.html");
        if (!File.Exists(dist)) return true;
        DateTime lucDist = File.GetLastWriteTimeUtc(dist);
        DateTime moiNhat = DateTime.MinValue;
        foreach (string thuMuc in new string[] { "src", "may-chu", "public" })
        {
            string p = Path.Combine(thuMucDash, thuMuc);
            if (!Directory.Exists(p)) continue;
            foreach (string f in Directory.GetFiles(p, "*", SearchOption.AllDirectories))
            {
                DateTime t = File.GetLastWriteTimeUtc(f);
                if (t > moiNhat) moiNhat = t;
            }
        }
        foreach (string ten in new string[] { "vite.config.ts", "index.html", "package.json" })
        {
            string f = Path.Combine(thuMucDash, ten);
            if (File.Exists(f) && File.GetLastWriteTimeUtc(f) > moiNhat) moiNhat = File.GetLastWriteTimeUtc(f);
        }
        return moiNhat > lucDist;
    }

    // package-lock.json moi hon node_modules\.package-lock.json (vd vua git pull them thu vien) -> npm install lai.
    // npm ghi .package-lock.json SAU package-lock.json, nen cho lech 2 s.
    static bool LockMoiHon()
    {
        string lockGoc = Path.Combine(thuMucDash, "package-lock.json");
        string lockNm = Path.Combine(thuMucDash, "node_modules\\.package-lock.json");
        if (!File.Exists(lockGoc)) return false;
        if (!File.Exists(lockNm)) return true;
        return File.GetLastWriteTimeUtc(lockGoc) > File.GetLastWriteTimeUtc(lockNm).AddSeconds(2);
    }

    static bool CoScriptPreview()
    {
        try
        {
            string json = File.ReadAllText(Path.Combine(thuMucDash, "package.json"));
            return Regex.IsMatch(json, "\"preview\"\\s*:");
        }
        catch { return false; }
    }

    static string LoiNpm(int ma, string thongBao, string log)
    {
        if (ma == 9009)
            return "Khong tim thay npm. Can cai Node.js (ban 22.5 tro len) tu https://nodejs.org roi mo lai.";
        if (ma == -2)
            thongBao += "\n(Qua thoi gian cho - lenh van co the dang chay ngam.)";
        return thongBao + "\n\n" + DuoiLog(log, 8) + "\n\nNhat ky: " + log;
    }

    // ================= Cua so app =================

    static string MoCuaSoApp(string url)
    {
        string[] ung = {
            @"C:\Program Files\Google\Chrome\Application\chrome.exe",
            @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                         @"Google\Chrome\Application\chrome.exe"),
            @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        };
        foreach (string exe in ung)
        {
            if (!File.Exists(exe)) continue;
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(exe, "--app=" + url);
                psi.UseShellExecute = false;
                Process.Start(psi);
                return Path.GetFileNameWithoutExtension(exe);
            }
            catch { }
        }
        try
        {
            Process.Start(url);   // khong co Chrome/Edge: mo bang trinh duyet mac dinh (co thanh dia chi)
            return "trinh duyet mac dinh";
        }
        catch
        {
            lock (khoa) { canhBao.Add("Khong mo duoc trinh duyet. Tu mo: " + url); }
            return "khong mo duoc";
        }
    }

    // ================= Tien ich =================

    // Chay "lenh" an qua cmd, ghi stdout+stderr vao file (khong qua ong dan, nen tien trinh con van chay
    // tiep khi launcher thoat - server dashboard song ngam nho vay).
    static Process ChayAn(string lenh, string thuMuc, string log)
    {
        try
        {
            ProcessStartInfo psi = new ProcessStartInfo("cmd.exe",
                "/d /s /c \"" + lenh + " > \"" + log + "\" 2>&1\"");
            psi.WorkingDirectory = thuMuc;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.EnvironmentVariables["WSL_UTF8"] = "1";   // loi cua chinh wsl.exe ra UTF-8 thay vi UTF-16
            psi.EnvironmentVariables["NO_COLOR"] = "1";
            return Process.Start(psi);
        }
        catch { return null; }
    }

    // Chay va cho xong. Tra ma thoat; -1 = khong chay duoc, -2 = qua gio (de no chay tiep).
    static int ChayCho(string lenh, string thuMuc, string log, int giay)
    {
        Process p = ChayAn(lenh, thuMuc, log);
        if (p == null) return -1;
        if (!p.WaitForExit(giay * 1000)) return -2;
        return p.ExitCode;
    }

    // File log moi cho mot buoc; file cu con bi tien trinh cua lan truoc giu thi dung ten khac.
    static string FileLogTrong(string ten)
    {
        string p = Path.Combine(thuMucLog, ten + ".log");
        try
        {
            using (new FileStream(p, FileMode.Create, FileAccess.Write, FileShare.None)) { }
            return p;
        }
        catch
        {
            return Path.Combine(thuMucLog, ten + "-" + Process.GetCurrentProcess().Id + ".log");
        }
    }

    static List<string> DocDong(string duongDan)
    {
        List<string> ra = new List<string>();
        if (duongDan == null) return ra;
        try
        {
            using (FileStream fs = new FileStream(duongDan, FileMode.Open, FileAccess.Read,
                                                  FileShare.ReadWrite | FileShare.Delete))
            using (StreamReader r = new StreamReader(fs, Encoding.UTF8))
            {
                string d;
                while ((d = r.ReadLine()) != null) ra.Add(d);
            }
        }
        catch { }
        return ra;
    }

    static string DuoiLog(string duongDan, int soDong)
    {
        List<string> dong = new List<string>();
        foreach (string d in DocDong(duongDan))
        {
            string s = Regex.Replace(d, "\x1b\\[[0-9;]*[A-Za-z]", "").TrimEnd();
            if (s.Length == 0 || s.StartsWith("@@ ")) continue;
            dong.Add(s.Length > 160 ? s.Substring(0, 160) + "..." : s);
        }
        int tu = Math.Max(0, dong.Count - soDong);
        return string.Join("\n", dong.GetRange(tu, dong.Count - tu).ToArray());
    }

    static bool Song(string url)
    {
        try
        {
            HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
            req.Timeout = 1500;
            req.Proxy = null;              // Fiddler / VPN dat proxy he thong: localhost phai di thang
            req.KeepAlive = false;
            req.AllowAutoRedirect = false;
            using (req.GetResponse()) return true;
        }
        catch (WebException e)
        {
            if (e.Response == null) return false;
            e.Response.Close();
            return true;                   // co phan hoi HTTP (ke ca 4xx/5xx) = server dang song
        }
        catch
        {
            return false;
        }
    }

    static void DatDash(string trang, bool demGiay)
    {
        lock (khoa)
        {
            trangDash = trang;
            demGiayDash = demGiay;
            lucDash = DateTime.Now;
        }
    }

    static string NoiDungO()
    {
        string dash, trinh;
        lock (khoa)
        {
            dash = trangDash;
            if (demGiayDash) dash += " (" + (int)(DateTime.Now - lucDash).TotalSeconds + " s)";
            trinh = trinhDaMo;
        }
        StringBuilder sb = new StringBuilder();
        sb.AppendLine("Velxio + broker (WSL) : " + TrangThaiWsl());
        sb.AppendLine("Dashboard             : " + dash);
        sb.AppendLine();
        if (trinh == null)
            sb.AppendLine("Lan dau sau khi bat may: Velxio mat 1-2 phut, build mat ~30 s.");
        else
            sb.AppendLine("Da mo app (" + trinh + "). O tu dong khi Velxio + broker xong; bam X = an o.");
        sb.Append("Nhat ky: " + thuMucLog);
        return sb.ToString();
    }

    static void HienHop(string noiDung, MessageBoxIcon bieuTuong)
    {
        if (o != null && o.IsHandleCreated)
        {
            o.Invoke((MethodInvoker)delegate
            {
                // O dang an (bam X sau khi mo app) hay thu nho thi hop con cua no cung bi an: hien o lai truoc
                if (!o.Visible) o.Show();
                if (o.WindowState == FormWindowState.Minimized) o.WindowState = FormWindowState.Normal;
                // Ghim o tren cung trong luc hien hop (hop con cua cua so TopMost cung TopMost), de cua so app
                // Chrome vua mo khong che mat hop
                bool ghimCu = o.TopMost;
                o.DangHienHop = true;
                o.TopMost = true;
                o.Activate();
                try { MessageBox.Show(o, noiDung, Ten, MessageBoxButtons.OK, bieuTuong); }
                finally
                {
                    o.DangHienHop = false;
                    o.TopMost = ghimCu;    // ghimCu = true (chua mo app, 20 s dau): dong ho tu bo ghim khi het 20 s
                }
            });
        }
        else
        {
            MessageBox.Show(noiDung, Ten, MessageBoxButtons.OK, bieuTuong);
        }
    }

    static void Dong()
    {
        if (o == null || !o.IsHandleCreated) return;
        o.BeginInvoke((MethodInvoker)delegate { o.DongHan(); });
    }
}

// O nho "Dang bat..." - ve lai moi 300 ms tu Program.NoiDungO
class OTienDo : Form
{
    public Func<string> NoiDung;
    readonly Label nhan;
    readonly System.Windows.Forms.Timer dongHo;
    // Bam X / Alt+F4: chua mo app -> chi thu nho (dong giua chung de lai viec do dang); da mo app -> AN o
    // (luong lam viec van cho WSL va con hien duoc hop loi). Chi luong lam viec dong han (DongHan).
    bool daMoApp;
    bool dongThat;

    public OTienDo()
    {
        Text = "Khoa Cua - dang bat";
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = true;     // npm install / build co the mat vai phut: cho thu nho xuong taskbar
        ControlBox = true;
        ShowInTaskbar = true;
        // O nho o goc duoi phai, KHONG ghim tren cung: nguoi dung van lam viec khac trong luc cho
        StartPosition = FormStartPosition.Manual;
        TopMost = false;
        ClientSize = new Size(560, 112);
        Rectangle vung = Screen.PrimaryScreen.WorkingArea;
        Location = new Point(vung.Right - Width - 12, vung.Bottom - Height - 12);
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

        nhan = new Label();
        nhan.Dock = DockStyle.Fill;
        nhan.Font = new Font("Consolas", 8.25f);
        nhan.Padding = new Padding(10, 8, 10, 6);
        Controls.Add(nhan);

        dongHo = new System.Windows.Forms.Timer();
        dongHo.Interval = 300;
        dongHo.Tick += delegate { VeLai(); };
        dongHo.Start();
        VeLai();
    }

    // true trong luc HienHop dang hien hop: dong ho khong duoc bo ghim (bo ghim o = hop con cung mat TopMost,
    // vong lap cua MessageBox van chay Timer nay). Chi doc/ghi tren luong giao dien.
    public bool DangHienHop;

    void VeLai()
    {
        if (NoiDung == null) return;
        try { nhan.Text = NoiDung(); } catch { }
    }

    // Goi tu luong lam viec khi da mo cua so app: bo TopMost, bam X thi an o (viec ngam van chay tiep)
    public void DaMoApp()
    {
        if (!IsHandleCreated) return;
        BeginInvoke((MethodInvoker)delegate
        {
            daMoApp = true;
            TopMost = false;
            Text = "Khoa Cua - da mo app";
            Hide();     // app da mo -> an o; viec ngam (Velxio, broker) van chay, loi van hien hop
        });
    }

    public void DongHan()
    {
        dongThat = true;
        dongHo.Stop();
        Close();
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!dongThat && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            if (daMoApp) Hide();
            else WindowState = FormWindowState.Minimized;
        }
        base.OnFormClosing(e);
    }
}
