// Firewall Knight launcher: a tiny local web server + window.
// Serves the game folder (where this .exe sits) on localhost and opens the
// default browser. Closing the window stops the server.
// Build: launcher\build.bat  (uses the C# compiler that ships with Windows / .NET Framework 4)
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("Firewall Knight")]
[assembly: System.Reflection.AssemblyProduct("Firewall Knight")]
[assembly: System.Reflection.AssemblyVersion("1.0.0.0")]

static class Program
{
    static HttpListener listener;
    static string root;
    static string url;

    static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        { ".html", "text/html; charset=utf-8" }, { ".htm", "text/html; charset=utf-8" },
        { ".js", "text/javascript; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
        { ".json", "application/json" }, { ".webp", "image/webp" }, { ".png", "image/png" },
        { ".jpg", "image/jpeg" }, { ".jpeg", "image/jpeg" }, { ".gif", "image/gif" },
        { ".svg", "image/svg+xml" }, { ".ico", "image/x-icon" }, { ".mp3", "audio/mpeg" },
        { ".ogg", "audio/ogg" }, { ".wav", "audio/wav" }, { ".woff2", "font/woff2" },
    };

    [STAThread]
    static void Main()
    {
        root = FindRoot();
        if (root == null)
        {
            MessageBox.Show("index.html 을 찾을 수 없습니다.\n실행 파일을 게임 폴더(index.html 이 있는 곳)에 두세요.",
                "Firewall Knight", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        if (!StartServer())
        {
            MessageBox.Show("로컬 서버를 시작하지 못했습니다. (사용 가능한 포트 없음)",
                "Firewall Knight", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        OpenBrowser();

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new LauncherForm());

        try { listener.Stop(); listener.Close(); } catch { }
    }

    // Look for index.html next to the exe, then one level up (when the exe lives in launcher\).
    static string FindRoot()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        for (int i = 0; i < 2 && dir != null; i++)
        {
            if (File.Exists(Path.Combine(dir, "index.html"))) return dir;
            DirectoryInfo parent = Directory.GetParent(dir);
            dir = parent == null ? null : parent.FullName;
        }
        return null;
    }

    static bool StartServer()
    {
        for (int port = 8123; port < 8173; port++)
        {
            HttpListener l = new HttpListener();
            l.Prefixes.Add("http://localhost:" + port + "/");
            try
            {
                l.Start();
                listener = l;
                url = "http://localhost:" + port + "/";
                Thread t = new Thread(ServeLoop);
                t.IsBackground = true;
                t.Start();
                return true;
            }
            catch (HttpListenerException) { l.Close(); }
        }
        return false;
    }

    static void ServeLoop()
    {
        while (listener != null && listener.IsListening)
        {
            HttpListenerContext ctx;
            try { ctx = listener.GetContext(); }
            catch { break; }
            ThreadPool.QueueUserWorkItem(Handle, ctx);
        }
    }

    static void Handle(object state)
    {
        HttpListenerContext ctx = (HttpListenerContext)state;
        HttpListenerResponse res = ctx.Response;
        try
        {
            string rel = Uri.UnescapeDataString(ctx.Request.Url.AbsolutePath).TrimStart('/');
            if (rel.Length == 0) rel = "index.html";
            string full = Path.GetFullPath(Path.Combine(root, rel.Replace('/', '\\')));
            bool inside = full.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase);
            if (!inside || !File.Exists(full))
            {
                res.StatusCode = 404;
            }
            else
            {
                string type;
                if (!Mime.TryGetValue(Path.GetExtension(full), out type)) type = "application/octet-stream";
                byte[] bytes = File.ReadAllBytes(full);
                res.ContentType = type;
                res.AddHeader("Cache-Control", "no-store");
                res.ContentLength64 = bytes.Length;
                res.OutputStream.Write(bytes, 0, bytes.Length);
            }
        }
        catch { try { res.StatusCode = 500; } catch { } }
        finally { try { res.Close(); } catch { } }
    }

    public static void OpenBrowser()
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch (Exception e) { MessageBox.Show("브라우저를 열지 못했습니다: " + e.Message + "\n주소: " + url); }
    }

    public static string Url { get { return url; } }

    class LauncherForm : Form
    {
        public LauncherForm()
        {
            Color bg = Color.FromArgb(8, 16, 34), panel = Color.FromArgb(14, 30, 60), cyan = Color.FromArgb(85, 214, 255);
            Text = "Firewall Knight";
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(380, 200);
            BackColor = bg;
            Font = new Font("Malgun Gothic", 9.5f);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            Label title = new Label();
            title.Text = "FIREWALL KNIGHT";
            title.ForeColor = cyan;
            title.Font = new Font("Segoe UI", 18f, FontStyle.Bold);
            title.AutoSize = false; title.TextAlign = ContentAlignment.MiddleCenter;
            title.SetBounds(0, 18, 380, 40);

            Label info = new Label();
            info.Text = "게임 서버 실행 중 · " + Url + "\n이 창을 닫으면 게임 서버가 종료됩니다.";
            info.ForeColor = Color.FromArgb(160, 190, 225);
            info.AutoSize = false; info.TextAlign = ContentAlignment.MiddleCenter;
            info.SetBounds(10, 62, 360, 48);

            Button play = MakeButton("▶  게임 열기", cyan, Color.FromArgb(3, 20, 38));
            play.SetBounds(40, 124, 150, 44);
            play.Click += delegate { OpenBrowser(); };

            Button quit = MakeButton("종료", panel, cyan);
            quit.SetBounds(200, 124, 140, 44);
            quit.Click += delegate { Close(); };

            Controls.Add(title); Controls.Add(info); Controls.Add(play); Controls.Add(quit);
            AcceptButton = play;
        }

        static Button MakeButton(string text, Color back, Color fore)
        {
            Button b = new Button();
            b.Text = text;
            b.FlatStyle = FlatStyle.Flat;
            b.FlatAppearance.BorderColor = Color.FromArgb(85, 214, 255);
            b.BackColor = back; b.ForeColor = fore;
            b.Font = new Font("Malgun Gothic", 10.5f, FontStyle.Bold);
            b.Cursor = Cursors.Hand;
            return b;
        }
    }
}
