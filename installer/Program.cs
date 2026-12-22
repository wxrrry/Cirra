using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

namespace Cirra.Installer
{
    internal static class Program
    {
        internal const string AppVersion = "__APP_VERSION__";

        [STAThread]
        private static int Main(string[] args)
        {
            string silentDir = null;
            bool silent = false;
            bool uninstall = false;
            bool desktop = true;
            bool startMenu = true;

            foreach (var a in args)
            {
                if (a.Equals("--uninstall", StringComparison.OrdinalIgnoreCase) ||
                    a.Equals("/UNINSTALL", StringComparison.OrdinalIgnoreCase))
                    uninstall = true;
                else if (a.Equals("/S", StringComparison.OrdinalIgnoreCase) ||
                    a.Equals("--silent", StringComparison.OrdinalIgnoreCase) ||
                    a.Equals("/UPDATE", StringComparison.OrdinalIgnoreCase))
                    silent = true;
                else if (a.StartsWith("/D=", StringComparison.OrdinalIgnoreCase))
                    silentDir = a.Substring(3).Trim('"');
                else if (a.Equals("/NODESKTOP", StringComparison.OrdinalIgnoreCase))
                    desktop = false;
                else if (a.Equals("/DESKTOP", StringComparison.OrdinalIgnoreCase))
                    desktop = true;
                else if (a.Equals("/NOSTARTMENU", StringComparison.OrdinalIgnoreCase))
                    startMenu = false;
                else if (a.Equals("/STARTMENU", StringComparison.OrdinalIgnoreCase))
                    startMenu = true;
            }

            if (uninstall)
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new UninstallForm());
                return 0;
            }

            if (silent)
            {
                var existing = DetectExistingInstall();
                var defaultDir = existing != null && !string.IsNullOrWhiteSpace(existing.InstallDir)
                    ? existing.InstallDir
                    : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cirra");
                var dir = EnsureProjectFolder(silentDir ?? defaultDir);
                InstallFiles(dir, desktop, startMenu, null);
                return 0;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new InstallerForm());
            return 0;
        }

        internal sealed class ExistingInstallInfo
        {
            public string InstallDir;
            public string Version;
        }

        internal static ExistingInstallInfo DetectExistingInstall()
        {
            try
            {
                using (var ukey = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Cirra"))
                {
                    if (ukey != null)
                    {
                        var loc = ukey.GetValue("InstallLocation") as string;
                        var ver = ukey.GetValue("DisplayVersion") as string;
                        if (!string.IsNullOrWhiteSpace(loc) && File.Exists(Path.Combine(loc, "Cirra.exe")))
                        {
                            return new ExistingInstallInfo { InstallDir = loc, Version = ver ?? "" };
                        }
                    }
                }
            }
            catch { }

            var def = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cirra");
            if (File.Exists(Path.Combine(def, "Cirra.exe")))
            {
                return new ExistingInstallInfo { InstallDir = def, Version = "" };
            }
            return null;
        }

        internal static string EnsureProjectFolder(string chosenPath)
        {
            if (string.IsNullOrWhiteSpace(chosenPath)) return chosenPath;
            var trimmed = chosenPath.Trim().TrimEnd('\\', '/');
            var leaf = Path.GetFileName(trimmed);
            if (!string.Equals(leaf, "Cirra", StringComparison.OrdinalIgnoreCase))
            {
                return Path.Combine(trimmed, "Cirra");
            }
            return trimmed;
        }

        private static void KillRunning(string processName)
        {
            try
            {
                foreach (var p in Process.GetProcessesByName(processName))
                {
                    try
                    {
                        p.Kill();
                        p.WaitForExit(3000);
                    }
                    catch { }
                    finally
                    {
                        p.Dispose();
                    }
                }
            }
            catch { }
        }

        internal static void InstallFiles(string targetDir, bool desktopShortcut, bool startMenuShortcut, Action<int, string> onProgress)
        {
            Action<int, string> report = (pct, msg) => { if (onProgress != null) onProgress(pct, msg); };
            var isUpdate = File.Exists(Path.Combine(targetDir, "Cirra.exe"));

            report(8, isUpdate ? "Closing running Cirra processes..." : "Preparing installation folder...");
            KillRunning("Cirra");
            KillRunning("cirra-core");
            Thread.Sleep(250);

            Directory.CreateDirectory(targetDir);
            var fullTarget = Path.GetFullPath(targetDir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;

            using (var resStream = Assembly.GetEntryAssembly().GetManifestResourceStream("cirra.zip"))
            {
                if (resStream == null) throw new InvalidOperationException("Missing embedded package resource: cirra.zip");
                using (var archive = new ZipArchive(resStream, ZipArchiveMode.Read))
                {
                    int total = Math.Max(1, archive.Entries.Count);
                    int done = 0;
                    foreach (var entry in archive.Entries)
                    {
                        done++;
                        var rel = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                        if (string.IsNullOrEmpty(rel)) continue;
                        var destPath = Path.GetFullPath(Path.Combine(targetDir, rel));
                        if (!destPath.StartsWith(fullTarget, StringComparison.OrdinalIgnoreCase)) continue;

                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(destPath);
                            continue;
                        }

                        var parent = Path.GetDirectoryName(destPath);
                        if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);

                        ExtractEntryWithRetry(entry, destPath);
                        int pct = 12 + (int)((done * 76.0) / total);
                        if (done == 1 || done == total || done % 5 == 0)
                        {
                            report(pct, (isUpdate ? "Updating: " : "Installing: ") + entry.Name);
                        }
                    }
                }
            }

            var exePath = Path.Combine(targetDir, "Cirra.exe");
            try
            {
                var self = Assembly.GetEntryAssembly().Location;
                var uninst = Path.Combine(targetDir, "Cirra-Uninstaller.exe");
                if (!string.Equals(Path.GetFullPath(self), Path.GetFullPath(uninst), StringComparison.OrdinalIgnoreCase))
                {
                    File.Copy(self, uninst, true);
                }
            }
            catch { }
            report(91, "Creating shortcuts...");
            if (desktopShortcut)
            {
                var desk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Cirra.lnk");
                CreateShortcut(desk, exePath, targetDir);
            }
            if (startMenuShortcut)
            {
                var smDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.StartMenu), "Programs");
                Directory.CreateDirectory(smDir);
                CreateShortcut(Path.Combine(smDir, "Cirra.lnk"), exePath, targetDir);
            }

            report(96, "Registering Cirra in Windows...");
            RegisterWindowsApp(targetDir, exePath);
            report(100, isUpdate ? "Updated to v" + AppVersion : "Installation complete");
        }

        private static void ExtractEntryWithRetry(ZipArchiveEntry entry, string destPath)
        {
            for (int attempt = 0; attempt < 5; attempt++)
            {
                try
                {
                    using (var src = entry.Open())
                    using (var dst = File.Create(destPath))
                    {
                        src.CopyTo(dst);
                    }
                    return;
                }
                catch (IOException)
                {
                    if (attempt == 4) throw;
                    Thread.Sleep(350);
                }
                catch (UnauthorizedAccessException)
                {
                    if (attempt == 4) throw;
                    Thread.Sleep(350);
                }
            }
        }

        private static void RegisterWindowsApp(string targetDir, string exePath)
        {
            try
            {
                using (var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\App Paths\Cirra.exe"))
                {
                    if (key != null)
                    {
                        key.SetValue("", exePath);
                        key.SetValue("Path", targetDir);
                    }
                }
                using (var ukey = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Cirra"))
                {
                    if (ukey != null)
                    {
                        ukey.SetValue("DisplayName", "Cirra");
                        ukey.SetValue("DisplayVersion", AppVersion);
                        ukey.SetValue("Publisher", "wxrrry");
                        ukey.SetValue("InstallLocation", targetDir);
                        ukey.SetValue("DisplayIcon", exePath + ",0");
                        ukey.SetValue("UninstallString", "\"" + Path.Combine(targetDir, "Cirra-Uninstaller.exe") + "\" --uninstall");
                        ukey.SetValue("NoModify", 1, RegistryValueKind.DWord);
                        ukey.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                    }
                }
            }
            catch { }
        }

        internal static void PerformUninstall(string targetDir, bool removeProfile)
        {
            KillRunning("Cirra");
            KillRunning("cirra-core");
            Thread.Sleep(300);

            try
            {
                var desk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Cirra.lnk");
                if (File.Exists(desk)) File.Delete(desk);
            }
            catch { }
            try
            {
                var sm = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.StartMenu), "Programs", "Cirra.lnk");
                if (File.Exists(sm)) File.Delete(sm);
            }
            catch { }
            try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\App Paths\Cirra.exe", false); } catch { }
            try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Cirra", false); } catch { }

            if (removeProfile)
            {
                try
                {
                    var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Cirra");
                    if (Directory.Exists(profile)) Directory.Delete(profile, true);
                }
                catch { }
            }

            if (!string.IsNullOrEmpty(targetDir) && Directory.Exists(targetDir))
            {
                var args = "/c timeout /t 2 /nobreak >nul & rmdir /s /q \"" + targetDir + "\"";
                Process.Start(new ProcessStartInfo
                {
                    FileName = "cmd.exe",
                    Arguments = args,
                    WindowStyle = ProcessWindowStyle.Hidden,
                    CreateNoWindow = true
                });
            }
        }

        private static void CreateShortcut(string lnkPath, string targetExe, string workDir)
        {
            try
            {
                var t = Type.GetTypeFromProgID("WScript.Shell");
                if (t == null) return;
                dynamic shell = Activator.CreateInstance(t);
                var sc = shell.CreateShortcut(lnkPath);
                sc.TargetPath = targetExe;
                sc.WorkingDirectory = workDir;
                sc.IconLocation = targetExe + ",0";
                sc.Description = "Cirra — Atmospheric Desktop Browser";
                sc.Save();
                Marshal.FinalReleaseComObject(sc);
                Marshal.FinalReleaseComObject(shell);
            }
            catch { }
        }
    }

    internal sealed class CirraToggle : Control
    {
        public bool Checked { get; set; }

        public CirraToggle(string text, bool initial)
        {
            Text = text;
            Checked = initial;
            Size = new Size(486, 26);
            Cursor = Cursors.Hand;
            SetStyle(
                ControlStyles.UserPaint |
                ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer |
                ControlStyles.SupportsTransparentBackColor,
                true);
            BackColor = Color.Transparent;
        }

        protected override void OnClick(EventArgs e)
        {
            Checked = !Checked;
            Invalidate();
            base.OnClick(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var boxRect = new Rectangle(0, 4, 16, 16);
            var accent = Color.FromArgb(215, 201, 166);
            using (var pen = new Pen(Checked ? accent : Color.FromArgb(72, 92, 98), 1.3f))
                e.Graphics.DrawRectangle(pen, boxRect);

            if (Checked)
            {
                using (var b = new SolidBrush(accent))
                    e.Graphics.FillRectangle(b, 3, 7, 10, 10);
            }

            using (var tb = new SolidBrush(Checked ? Color.FromArgb(243, 241, 233) : Color.FromArgb(148, 162, 166)))
                e.Graphics.DrawString(Text, Font, tb, 26, 3);
        }
    }

    internal sealed class InstallerForm : Form
    {
        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();
        [DllImport("user32.dll")]
        private static extern int SendMessage(IntPtr hWnd, int Msg, int wParam, int lParam);

        private readonly TextBox _pathBox;
        private readonly CirraToggle _chkDesktop;
        private readonly CirraToggle _chkStart;
        private readonly CirraToggle _chkLaunch;
        private readonly Button _btnInstall;
        private readonly Button _btnBrowse;
        private readonly Label _status;
        private readonly Panel _progTrack;
        private readonly Panel _progFill;

        private readonly Color _accent = Color.FromArgb(215, 201, 166);

        public InstallerForm()
        {
            Text = "Cirra — Setup v" + Program.AppVersion;
            ClientSize = new Size(600, 440);
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(8, 12, 16);
            ForeColor = Color.FromArgb(243, 241, 233);
            Font = new Font("Segoe UI", 9.5f);
            DoubleBuffered = true;

            try
            {
                using (var s = Assembly.GetEntryAssembly().GetManifestResourceStream("logo.ico"))
                {
                    if (s != null) Icon = new Icon(s);
                }
            }
            catch { }

            MouseDown += (s, e) =>
            {
                if (e.Button == MouseButtons.Left && e.Y < 84)
                {
                    ReleaseCapture();
                    SendMessage(Handle, 0xA1, 0x2, 0);
                }
            };

            var btnClose = new Label
            {
                Text = "✕",
                Location = new Point(558, 16),
                Size = new Size(28, 28),
                TextAlign = ContentAlignment.MiddleCenter,
                ForeColor = Color.FromArgb(140, 154, 160),
                BackColor = Color.Transparent,
                Cursor = Cursors.Hand
            };
            btnClose.MouseEnter += (s, e) => btnClose.ForeColor = Color.White;
            btnClose.MouseLeave += (s, e) => btnClose.ForeColor = Color.FromArgb(140, 154, 160);
            btnClose.Click += (s, e) => Close();

            var btnMin = new Label
            {
                Text = "—",
                Location = new Point(526, 16),
                Size = new Size(28, 28),
                TextAlign = ContentAlignment.MiddleCenter,
                ForeColor = Color.FromArgb(140, 154, 160),
                BackColor = Color.Transparent,
                Cursor = Cursors.Hand
            };
            btnMin.MouseEnter += (s, e) => btnMin.ForeColor = Color.White;
            btnMin.MouseLeave += (s, e) => btnMin.ForeColor = Color.FromArgb(140, 154, 160);
            btnMin.Click += (s, e) => WindowState = FormWindowState.Minimized;

            var logoBox = new PictureBox
            {
                Location = new Point(34, 28),
                Size = new Size(44, 44),
                SizeMode = PictureBoxSizeMode.Zoom,
                BackColor = Color.Transparent
            };
            try
            {
                using (var s = Assembly.GetEntryAssembly().GetManifestResourceStream("logo.png"))
                {
                    if (s != null)
                    {
                        using (var tmp = Image.FromStream(s))
                        {
                            logoBox.Image = new Bitmap(tmp);
                        }
                    }
                }
                if (logoBox.Image == null)
                {
                    using (var s = Assembly.GetEntryAssembly().GetManifestResourceStream("logo.ico"))
                    {
                        if (s != null)
                        {
                            using (var ico = new Icon(s, 48, 48))
                            {
                                logoBox.Image = ico.ToBitmap();
                            }
                        }
                    }
                }
            }
            catch { }

            var title = new Label
            {
                Text = "CIRRA",
                Font = new Font("Segoe UI", 15f, FontStyle.Regular),
                ForeColor = Color.FromArgb(243, 241, 233),
                BackColor = Color.Transparent,
                Location = new Point(92, 24),
                AutoSize = true
            };

            var sub = new Label
            {
                Text = "VERSION " + Program.AppVersion + "  ·  ATMOSPHERIC DESKTOP BROWSER",
                Font = new Font("Segoe UI", 8f, FontStyle.Regular),
                ForeColor = Color.FromArgb(142, 160, 164),
                BackColor = Color.Transparent,
                Location = new Point(92, 54),
                AutoSize = true
            };

            var card = new Panel
            {
                Location = new Point(34, 94),
                Size = new Size(532, 248),
                BackColor = Color.FromArgb(14, 22, 27)
            };
            card.Paint += (s, e) =>
            {
                using (var pen = new Pen(Color.FromArgb(38, 53, 60), 1))
                    e.Graphics.DrawRectangle(pen, 0, 0, card.Width - 1, card.Height - 1);
            };

            var lblPkg = new Label
            {
                Text = "PACKAGE:  Cirra.exe (Browser)  +  cirra-core.exe (Rust Core)",
                Font = new Font("Segoe UI", 8f, FontStyle.Bold),
                ForeColor = _accent,
                Location = new Point(22, 18),
                AutoSize = true
            };

            var lblDir = new Label
            {
                Text = "Installation folder / Папка установки (данные профиля сохраняются):",
                ForeColor = Color.FromArgb(205, 214, 216),
                Location = new Point(22, 48),
                AutoSize = true
            };

            var existing = Program.DetectExistingInstall();
            var initialDir = existing != null && !string.IsNullOrWhiteSpace(existing.InstallDir)
                ? existing.InstallDir
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cirra");

            _pathBox = new TextBox
            {
                Text = initialDir,
                Location = new Point(22, 74),
                Size = new Size(388, 26),
                BackColor = Color.FromArgb(22, 32, 38),
                ForeColor = Color.FromArgb(243, 241, 233),
                BorderStyle = BorderStyle.FixedSingle,
                Font = new Font("Consolas", 9.5f)
            };

            _btnBrowse = new Button
            {
                Text = "Browse...",
                Location = new Point(420, 73),
                Size = new Size(90, 26),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(26, 38, 44),
                ForeColor = Color.FromArgb(243, 241, 233),
                Cursor = Cursors.Hand
            };
            _btnBrowse.FlatAppearance.BorderColor = Color.FromArgb(62, 82, 88);
            _btnBrowse.Click += (s, e) =>
            {
                using (var dlg = new FolderBrowserDialog())
                {
                    dlg.Description = "Select base folder (Cirra folder will be created inside)";
                    dlg.SelectedPath = _pathBox.Text;
                    if (dlg.ShowDialog(this) == DialogResult.OK)
                    {
                        _pathBox.Text = Program.EnsureProjectFolder(dlg.SelectedPath);
                    }
                }
            };

            _chkDesktop = new CirraToggle("Add Cirra shortcut to Desktop / Ярлык на рабочий стол", true) { Location = new Point(22, 122) };
            _chkStart   = new CirraToggle("Add to Start Menu & Windows Search / Добавить в Пуск и поиск", true) { Location = new Point(22, 154) };
            _chkLaunch  = new CirraToggle("Launch Cirra after install / Запустить после установки", true) { Location = new Point(22, 186) };

            card.Controls.AddRange(new Control[] { lblPkg, lblDir, _pathBox, _btnBrowse, _chkDesktop, _chkStart, _chkLaunch });

            _progTrack = new Panel
            {
                Location = new Point(34, 366),
                Size = new Size(340, 3),
                BackColor = Color.FromArgb(30, 42, 48)
            };
            _progFill = new Panel
            {
                Location = new Point(0, 0),
                Size = new Size(0, 3),
                BackColor = _accent
            };
            _progTrack.Controls.Add(_progFill);

            _status = new Label
            {
                Text = "Ready to install / Готово к установке",
                Location = new Point(34, 378),
                Size = new Size(340, 36),
                Font = new Font("Segoe UI", 8.5f),
                ForeColor = Color.FromArgb(158, 174, 178),
                BackColor = Color.Transparent
            };

            _btnInstall = new Button
            {
                Text = "Install / Установить",
                Location = new Point(392, 362),
                Size = new Size(174, 42),
                FlatStyle = FlatStyle.Flat,
                BackColor = _accent,
                ForeColor = Color.FromArgb(8, 12, 16),
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            _btnInstall.FlatAppearance.BorderSize = 0;
            _btnInstall.Click += OnInstallClick;

            Action refreshMode = () =>
            {
                var info = Program.DetectExistingInstall();
                var curDir = Program.EnsureProjectFolder(_pathBox.Text);
                bool existsAtDir = !string.IsNullOrEmpty(curDir) && File.Exists(Path.Combine(curDir, "Cirra.exe"));
                if (existsAtDir || info != null)
                {
                    var verInfo = (info != null && !string.IsNullOrWhiteSpace(info.Version)) ? " (v" + info.Version + ")" : "";
                    _status.Text = "Installed" + verInfo + " → Update to v" + Program.AppVersion + " / Обновить";
                    _btnInstall.Text = "Update / Обновить";
                }
                else
                {
                    _status.Text = "Ready to install / Готово к установке";
                    _btnInstall.Text = "Install / Установить";
                }
            };
            _pathBox.TextChanged += (s, e) => refreshMode();
            refreshMode();

            Controls.AddRange(new Control[] { btnClose, btnMin, logoBox, title, sub, card, _progTrack, _status, _btnInstall });
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            base.OnPaintBackground(e);
            using (var brush = new LinearGradientBrush(
                ClientRectangle,
                Color.FromArgb(14, 24, 30),
                Color.FromArgb(5, 8, 11),
                135f))
            {
                e.Graphics.FillRectangle(brush, ClientRectangle);
            }
            using (var pen = new Pen(Color.FromArgb(42, 58, 66), 1))
                e.Graphics.DrawRectangle(pen, 0, 0, ClientSize.Width - 1, ClientSize.Height - 1);
        }

        private async void OnInstallClick(object sender, EventArgs e)
        {
            var dir = Program.EnsureProjectFolder(_pathBox.Text);
            if (string.IsNullOrEmpty(dir)) return;
            _pathBox.Text = dir;

            bool desktop = _chkDesktop.Checked;
            bool startMenu = _chkStart.Checked;
            bool launch = _chkLaunch.Checked;

            _btnInstall.Enabled = false;
            _btnBrowse.Enabled = false;
            _pathBox.Enabled = false;

            try
            {
                await Task.Run(() =>
                {
                    Program.InstallFiles(dir, desktop, startMenu, (pct, msg) =>
                    {
                        if (!IsDisposed && IsHandleCreated)
                        {
                            BeginInvoke((Action)(() =>
                            {
                                _progFill.Width = (int)(_progTrack.Width * (Math.Max(0, Math.Min(100, pct)) / 100.0));
                                _status.Text = msg;
                            }));
                        }
                    });
                });

                if (launch)
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = Path.Combine(dir, "Cirra.exe"),
                        WorkingDirectory = dir
                    });
                }
                Close();
            }
            catch (Exception ex)
            {
                _btnInstall.Enabled = true;
                _btnBrowse.Enabled = true;
                _pathBox.Enabled = true;
                _status.Text = "Error: " + ex.Message;
            }
        }
    }

    internal sealed class UninstallForm : Form
    {
        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();
        [DllImport("user32.dll")]
        private static extern int SendMessage(IntPtr hWnd, int Msg, int wParam, int lParam);

        private readonly Color _accent = Color.FromArgb(215, 201, 166);
        private readonly Color _danger = Color.FromArgb(224, 112, 102);

        public UninstallForm()
        {
            Text = "Cirra — Uninstall";
            ClientSize = new Size(560, 320);
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(8, 12, 16);
            ForeColor = Color.FromArgb(243, 241, 233);
            Font = new Font("Segoe UI", 9.5f);
            DoubleBuffered = true;

            MouseDown += (s, e) =>
            {
                if (e.Button == MouseButtons.Left && e.Y < 72)
                {
                    ReleaseCapture();
                    SendMessage(Handle, 0xA1, 0x2, 0);
                }
            };

            var info = Program.DetectExistingInstall();
            var dir = info != null && !string.IsNullOrWhiteSpace(info.InstallDir)
                ? info.InstallDir
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cirra");

            var title = new Label
            {
                Text = "UNINSTALL CIRRA",
                Font = new Font("Segoe UI", 14f, FontStyle.Regular),
                ForeColor = Color.FromArgb(243, 241, 233),
                BackColor = Color.Transparent,
                Location = new Point(34, 28),
                AutoSize = true
            };

            var sub = new Label
            {
                Text = "Remove Cirra from this computer / Удалить Cirra с этого компьютера",
                Font = new Font("Segoe UI", 8.5f),
                ForeColor = Color.FromArgb(148, 162, 166),
                BackColor = Color.Transparent,
                Location = new Point(34, 58),
                AutoSize = true
            };

            var card = new Panel
            {
                Location = new Point(34, 96),
                Size = new Size(492, 130),
                BackColor = Color.FromArgb(14, 22, 27)
            };
            card.Paint += (s, e) =>
            {
                using (var pen = new Pen(Color.FromArgb(38, 53, 60), 1))
                    e.Graphics.DrawRectangle(pen, 0, 0, card.Width - 1, card.Height - 1);
            };

            var pathLbl = new Label
            {
                Text = dir,
                Font = new Font("Consolas", 9f),
                ForeColor = _accent,
                Location = new Point(20, 22),
                Size = new Size(452, 28)
            };

            var chkProfile = new CirraToggle("Also delete profile data (%APPDATA%\\Cirra) / Удалить профиль", false)
            {
                Location = new Point(20, 72)
            };
            card.Controls.AddRange(new Control[] { pathLbl, chkProfile });

            var btnCancel = new Button
            {
                Text = "Cancel / Отмена",
                Location = new Point(196, 250),
                Size = new Size(150, 40),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(26, 38, 44),
                ForeColor = Color.FromArgb(243, 241, 233),
                Cursor = Cursors.Hand
            };
            btnCancel.FlatAppearance.BorderColor = Color.FromArgb(62, 82, 88);
            btnCancel.Click += (s, e) => Close();

            var btnRemove = new Button
            {
                Text = "Uninstall / Удалить",
                Location = new Point(358, 250),
                Size = new Size(168, 40),
                FlatStyle = FlatStyle.Flat,
                BackColor = _danger,
                ForeColor = Color.FromArgb(12, 10, 10),
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnRemove.FlatAppearance.BorderSize = 0;
            btnRemove.Click += (s, e) =>
            {
                btnRemove.Enabled = false;
                Program.PerformUninstall(dir, chkProfile.Checked);
                Close();
            };

            Controls.AddRange(new Control[] { title, sub, card, btnCancel, btnRemove });
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            base.OnPaintBackground(e);
            using (var brush = new LinearGradientBrush(
                ClientRectangle,
                Color.FromArgb(14, 24, 30),
                Color.FromArgb(5, 8, 11),
                135f))
            {
                e.Graphics.FillRectangle(brush, ClientRectangle);
            }
            using (var pen = new Pen(Color.FromArgb(42, 58, 66), 1))
                e.Graphics.DrawRectangle(pen, 0, 0, ClientSize.Width - 1, ClientSize.Height - 1);
        }
    }
}
