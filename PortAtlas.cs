using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Diagnostics;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class Atlas : Form {
    const string Home = "https://portatlas.invalid/";
    readonly string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PortAtlas2024-Public");
    readonly WebView2 web = new WebView2 { Dock=DockStyle.Fill, TabStop=false };
    readonly Panel viewport = new Panel { Dock=DockStyle.Fill, TabStop=false };
    readonly StartupScreen splash = new StartupScreen();
    bool preparingFrame;
    readonly ZipArchive assets = new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("assets"));
    readonly JavaScriptSerializer json = new JavaScriptSerializer {MaxJsonLength=8000000};
    ArchiveIndex active,draft;
    CancellationTokenSource scanning;
    TaskCompletionSource<string> inspected;
    string root {get {return active.Data.root;}}
    string cacheFile {get {return Path.Combine(profile,"archive-v1.json");}}
    CoreWebView2 core;
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread] static void Main() {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        try {
            // Ignore an extra launch only while the first window is loading.
            bool first;
            using(var startup=new Mutex(false,@"Local\PortAtlas2024-Public.Starting",out first)){
                if(!first)return;
                using(var window=new Atlas()){
                    window.splash.Disposed+=delegate{startup.Dispose();};
                    Application.Run(window);
                }
            }
        }
        catch(Exception ex) { MessageBox.Show(ex.Message, "Port Atlas"); }
    }
    Atlas() {
        Text = "Port Atlas 2024";
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        Width = 1440; Height = 940;
        MinimumSize = new System.Drawing.Size(850,570);
        WindowState = FormWindowState.Maximized;
        BackColor=viewport.BackColor=web.BackColor=web.DefaultBackgroundColor=splash.BackColor;
        // Keep Chromium rendering at its final size and position. Only the
        // parent is clipped, so animation frames continue during startup.
        viewport.Region=new System.Drawing.Region(System.Drawing.Rectangle.Empty);
        viewport.Controls.Add(web);
        Controls.Add(viewport);
        Controls.Add(splash);
#if TEST
        Opacity=0; ShowInTaskbar=false;
        profile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"qa-profile");
#endif
        FormClosing+=(s,e)=>{if(scanning!=null)scanning.Cancel();};
        Shown+=Setup;
    }
    [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd,int attribute,ref int value,int size);
    void StartupTransitions(bool loading){
        const int DWMWA_TRANSITIONS_FORCEDISABLED=3;
        int disable=loading?1:0;
        DwmSetWindowAttribute(Handle,DWMWA_TRANSITIONS_FORCEDISABLED,ref disable,sizeof(int));
    }
    protected override void OnHandleCreated(EventArgs args){
        base.OnHandleCreated(args);
        if(splash!=null&&!splash.IsDisposed)StartupTransitions(true);
    }
    protected override void OnVisibleChanged(EventArgs args){
        if(Visible&&splash!=null&&!splash.IsDisposed){
            splash.CreateControl();
            splash.Refresh();
        }
        base.OnVisibleChanged(args);
    }
    void LoadCatalog(){
        Directory.CreateDirectory(profile);
        using(var reader=new StreamReader(assets.GetEntry("countries.json").Open()))
            ArchiveIndex.SetCountries(reader.ReadToEnd());
        active=ArchiveIndex.Empty();
        if(File.Exists(cacheFile)){
            try { active=ArchiveIndex.Load(File.ReadAllText(cacheFile)); }
            catch(Exception ex) { Debug.WriteLine(ex.Message); }
        }
    }
    [System.Runtime.InteropServices.DllImport("dwmapi.dll")] static extern int DwmFlush();
    async Task Reveal(){
        if(preparingFrame||splash.IsDisposed||IsDisposed)return;
        preparingFrame=true;
        // Replace Loading with the composited page before exposing the live
        // browser. Both layers then show the same content during the swap.
        try {
            using(var frame=new MemoryStream()){
                await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,frame);
                if(IsDisposed||splash.IsDisposed)return;
                frame.Position=0;
                using(var image=System.Drawing.Image.FromStream(frame))splash.Present(image);
            }
            DwmFlush();
        }catch(Exception error){Debug.WriteLine(error.Message);}
        if(IsDisposed||splash.IsDisposed)return;
        web.TabStop=true;
        if(ContainsFocus||Form.ActiveForm==this)web.Focus();
        viewport.Region=null;
        DwmFlush();
        splash.Dispose();
        StartupTransitions(false);
    }
    async void Setup(object sender,EventArgs args) {
        try {
            string options="--disable-features=msEdgeSidebarV2";
#if TEST
            options+=" --remote-debugging-port=19472";
#endif
            var catalog=Task.Run((Action)LoadCatalog);
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(profile,"view"),new CoreWebView2EnvironmentOptions(options));
            if(IsDisposed)return;
            // Set the background before the native controller is constructed.
            // Older runtimes still have the matching WinForms background.
            CoreWebView2ControllerOptions controller=null;
            try{
                controller=env.CreateCoreWebView2ControllerOptions();
                controller.DefaultBackgroundColor=splash.BackColor;
            }catch(NotImplementedException){controller=null;}
            if(controller==null)await web.EnsureCoreWebView2Async(env);
            else await web.EnsureCoreWebView2Async(env,controller);
            await catalog;
            if(IsDisposed)return;
            core=web.CoreWebView2;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.NavigationStarting+=(s,e)=>{e.Cancel=e.Uri!=Home;};
            core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested+=Serve;
            core.WebMessageReceived+=Command;
            core.Navigate(Home);
            // A minimized WebView may suspend requestAnimationFrame entirely.
            int elapsed=0;
            while(!IsDisposed&&!splash.IsDisposed){
                await Task.Delay(1000);
                if(IsDisposed||splash.IsDisposed)return;
                if(WindowState==FormWindowState.Minimized){elapsed=0;continue;}
                if(++elapsed>=30)throw new TimeoutException("The map did not finish loading.");
            }
        } catch(Exception ex) {
            if(IsDisposed)return;
            MessageBox.Show("Startup failed. Check WebView2 and the catalog.\n\n"+ex.Message,Text);
            Close();
        }
    }
    static bool Valid(string dir) {
        return Path.IsPathRooted(dir) && (Directory.Exists(Path.Combine(dir,"00_Findaport DOCS"))
            || Directory.Exists(Path.Combine(dir,"01_ISPS")) || Directory.Exists(Path.Combine(dir,"02_World Atlas and UNLOCODE list"))
            || (Directory.Exists(Path.Combine(dir,"Albania")) && Directory.Exists(Path.Combine(dir,"Russia"))));
    }
    void Send(object message) { if(!IsDisposed) core.PostWebMessageAsJson(json.Serialize(message)); }
    async Task Rescan(string choice) {
        if(scanning!=null)return;
        scanning=new CancellationTokenSource();
        var token=scanning.Token;
        try {
            if(String.IsNullOrWhiteSpace(choice)||!Path.IsPathRooted(choice)||!await Task.Run(()=>Valid(choice))){Send(new{error="folder"});return;}
            choice=Path.GetFullPath(choice);
            var progress=new Progress<Tuple<int,string>>(p=>{
                if(scanning!=null&&!token.IsCancellationRequested&&!IsDisposed)
                    Send(new{progress=p.Item1,folder=p.Item2});
            });
            var previous=String.Equals(root,choice,StringComparison.OrdinalIgnoreCase)?active:ArchiveIndex.Empty();
            draft=await Task.Run(()=>previous.Scan(choice,(n,path)=>
                ((IProgress<Tuple<int,string>>)progress).Report(Tuple.Create(n,path)),token),token);
            if(draft.Inspect.Count>0){
                inspected=new TaskCompletionSource<string>();
                using(token.Register(()=>inspected.TrySetCanceled())){
                    token.ThrowIfCancellationRequested();
                    Send(new{inspect=draft.Inspect,version=draft.Data.version});
                    string result=await inspected.Task;
                    draft.AddCards(result);
                }
            }
            await Task.Run(()=>{
                draft.CompareLocations(token);
                draft.Save(cacheFile,token);
            },token);
            active=draft;
            Send(new{updated=true,root=root,valid=true,files=active.FileCount,locations=active.Data.points.Length});
        } catch(OperationCanceledException){Send(new{cancelled=true});}
        catch(Exception ex){Send(new{error="scan",detail=ex.Message});}
        finally {
            draft=null;inspected=null;
            scanning.Dispose();scanning=null;
        }
    }
    async void Command(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
        if(e.Source!=Home)return;
        try {
            var msg=json.Deserialize<Dictionary<string,string>>(e.WebMessageAsJson);
            var cmd=msg["cmd"];
            if(cmd=="ready"){await Reveal();return;}
            if(cmd=="init"){
                if(scanning!=null)scanning.Cancel();
                var current=active;
                bool ok=await Task.Run(()=>Valid(current.Data.root));
                if(active==current)Send(new{root=root,valid=ok});
                return;
            }
            if(cmd=="browse"){
                using(var dialog=new FolderBrowserDialog {
                    Description="World Ports Info 2024",ShowNewFolderButton=false,SelectedPath=root
                }) if(dialog.ShowDialog(this)==DialogResult.OK) Send(new{selected=dialog.SelectedPath});
                return;
            }
            if(cmd=="set"||cmd=="rescan"){
                await Rescan(cmd=="set"?msg["path"].Trim().Trim('"'):root);return;
            }
            if(cmd=="cancelScan"){if(scanning!=null)scanning.Cancel();return;}
            if(cmd=="cards"){
                if(inspected!=null&&msg["version"]==draft.Data.version)inspected.TrySetResult(msg["cards"]);
                return;
            }
            if(cmd!="show"&&cmd!="open")return;
            if(msg["version"]!=active.Data.version)return;
            int id=int.Parse(msg["id"]);
            string file=Path.Combine(root,active.Paths[id]);
            if(cmd=="show"){
                if(active.Types[id]=="dir" && Directory.Exists(file)) Process.Start("explorer.exe","\""+file+"\"");
                else if(File.Exists(file)) Process.Start("explorer.exe","/select,\""+file+"\"");
                else Send(new{error="missing"});
            }
            if(cmd=="open" && active.Types[id]!="dir"){
                if(!File.Exists(file)){Send(new{error="missing"});return;}
                if(!Regex.IsMatch(active.Types[id],@"^(pdf|jpg|jpeg|png|gif|svg|webp|tiff?|zip|rar|docx?|rtf|odt|xlsx?|ods|csv|txt|pptx?|dgn|dwg)$")
                    || Path.GetExtension(file).Length==0) Process.Start("explorer.exe","/select,\""+file+"\"");
                else Process.Start(new ProcessStartInfo(file){UseShellExecute=true,Verb="open"});
            }
        } catch(Exception) {Send(new{error="open"});}
    }
    static string Mime(string ext) {
        switch(ext) {
            case "html":return "text/html; charset=utf-8";
            case "js":case "mjs":return "text/javascript; charset=utf-8";
            case "css":return "text/css";
            case "json":return "application/json; charset=utf-8";
            case "svg":return "image/svg+xml";
            case "pdf":return "application/pdf";
            case "wasm":return "application/wasm";
            case "jpg":case "jpeg":return "image/jpeg";
            case "gif":case "webp":case "png":return "image/"+ext;
            default:return "application/octet-stream";
        }
    }
    CoreWebView2WebResourceResponse Reply(Stream stream,string type,int code=200,string headers="") {
        return core.Environment.CreateWebResourceResponse(stream,code,code==200?"OK":code==206?"Partial Content":"Not Found",
            "Content-Type: "+type+"\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\n"+
            "Content-Length: "+(stream==null?0:stream.Length)+"\r\n"+headers);
    }
    readonly SemaphoreSlim thumbnails=new SemaphoreSlim(2);
    async void Serve(object sender,CoreWebView2WebResourceRequestedEventArgs e) {
        var deferral=e.GetDeferral();
        try {
            var url=e.Request.Uri;
            if(!url.StartsWith(Home,StringComparison.Ordinal)||e.Request.Method!="GET")throw new IOException();
            var name=url.Substring(Home.Length).Split('?')[0];
            if(name=="")name="index.html";
            if(name=="catalog.json"){
                e.Response=Reply(new MemoryStream(active.Bytes,false),Mime("json"));return;
            }
            var entry=assets.GetEntry(name);
            if(entry!=null) {
                var mem=new MemoryStream((int)entry.Length);
                using(var input=entry.Open())input.CopyTo(mem);
                mem.Position=0;
                e.Response=Reply(mem,Mime(Path.GetExtension(name).TrimStart('.')));
                return;
            }
            var parts=name.Split('/');
            if(parts.Length!=2)throw new IOException();
            int id=int.Parse(parts[1]);
            var source=parts[0]=="inspect"?draft:active;
            if(source==null||!url.EndsWith("?v="+source.Data.version,StringComparison.Ordinal))throw new IOException();
            if(parts[0]=="inspect"){
                if(!source.Inspect.Contains(id))throw new IOException();
                string card=Path.Combine(source.Data.root,source.Paths[id]);
                var bytes=await Task.Run(()=>File.ReadAllBytes(card));
                e.Response=Reply(new MemoryStream(bytes,false),Mime("pdf"));
                return;
            }
            var path=Path.Combine(source.Data.root,source.Paths[id]);
            string ext=source.Types[id];
            if(parts[0]=="thumb" || (parts[0]=="file" && ext=="tiff")) {
                await thumbnails.WaitAsync();
                try {
                    var bytes=await Task.Run(()=>Preview.Jpeg(path,parts[0]=="thumb"?400:5600));
                    e.Response=Reply(bytes,"image/jpeg");
                } finally {thumbnails.Release();}
            } else if(parts[0]=="preview"){
                var data=await Task.Run(()=>Preview.Read(path,ext));
                e.Response=Reply(new MemoryStream(Encoding.UTF8.GetBytes(json.Serialize(data))),Mime("json"));
            } else if(parts[0]=="file" && ext!="dir") {
                string range=e.Request.Headers.Contains("Range")?e.Request.Headers.GetHeader("Range"):"";
                var m=Regex.Match(range,@"^bytes=(\d+)-(\d*)$");
                var f=await Task.Run(()=>new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete));
                if(m.Success){
                    using(f) {
                        long a=long.Parse(m.Groups[1].Value),len=f.Length;
                        long b=Math.Min(len-1,m.Groups[2].Value==""?len-1:long.Parse(m.Groups[2].Value));
                        if(a>b||b-a>8388608)throw new IOException();
                        byte[] bytes=new byte[b-a+1]; f.Position=a;
                        int pos=0,n;
                        while(pos<bytes.Length && (n=await f.ReadAsync(bytes,pos,bytes.Length-pos))>0)pos+=n;
                        e.Response=Reply(new MemoryStream(bytes),Mime(ext),206,"Accept-Ranges: bytes\r\nContent-Range: bytes "+a+"-"+b+"/"+len+"\r\n");
                    }
                } else {
                    e.Response=Reply(f,Mime(ext),200,"Accept-Ranges: bytes\r\n");
                }
            } else throw new IOException();
        } catch(Exception) {if(!IsDisposed)e.Response=Reply(null,"text/plain",404);}
        finally {deferral.Complete();}
    }
}
