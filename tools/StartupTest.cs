using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Drawing;
using System.Windows.Forms;
internal class StartupTest {
    [STAThread] static int Main(){
        Application.EnableVisualStyles();
        var dir=AppDomain.CurrentDomain.BaseDirectory;
        var lib=Assembly.LoadFrom(Path.Combine(dir,"PortAtlas.exe"));
        var type=lib.GetType("Atlas",true);
        var window=(Form)Activator.CreateInstance(type,true);
        if(window.Opacity!=0)throw new InvalidOperationException("Use a TEST build");
        var clock=Stopwatch.StartNew();
        var splash=window.Controls[window.Controls[0].GetType().Name=="StartupScreen"?0:1];
        if(splash.GetType().Name!="StartupScreen")throw new InvalidOperationException("Missing loading panel");
        if(splash.Text!="Loading"){Console.WriteLine("Expected Loading as the only startup status");return 1;}
        var viewport=window.Controls[window.Controls[0]==splash?1:0] as Panel;
        if(viewport==null||viewport.Region==null){Console.WriteLine("WebView needs a clipped stationary host");return 1;}
        var web=viewport.Controls[0];
        int reveals=0,moves=0;
        bool frameReady=false;
        web.LocationChanged+=delegate{moves++;};
        viewport.LocationChanged+=delegate{moves++;};
        viewport.RegionChanged+=delegate{
            if(viewport.Region!=null)return;
            reveals++;
            frameReady=!splash.IsDisposed&&splash.GetType().GetField("firstFrame",BindingFlags.Instance|BindingFlags.NonPublic).GetValue(splash)!=null;
        };
        var timer=new Timer{Interval=40};
        bool captured=false,early=false;
        long revealed=-1;
        int result=1;
        timer.Tick+=delegate{
            if(clock.ElapsedMilliseconds>15000){Console.WriteLine("Launch timeout");timer.Stop();window.Close();return;}
            if(!splash.IsDisposed){
                if(!splash.Visible||!splash.Bounds.Equals(window.ClientRectangle)||
                   viewport.Region==null||viewport.Region.IsVisible(window.ClientRectangle)||
                   viewport.Bounds!=window.ClientRectangle||web.Bounds!=window.ClientRectangle)early=true;
                if(!captured){
                    using(var img=new Bitmap(splash.Width,splash.Height)){
                        splash.DrawToBitmap(img,splash.ClientRectangle);
                        img.Save(Path.Combine(dir,"..","splash.png"),System.Drawing.Imaging.ImageFormat.Png);
                    }
                    captured=true;
                }
            }else if(revealed<0){
                revealed=clock.ElapsedMilliseconds;
                Console.WriteLine("Loading panel released at "+revealed+" ms.");
            }else if(clock.ElapsedMilliseconds-revealed>650){
                timer.Stop();
                if(captured&&!early&&frameReady&&moves==0&&window.Controls[0]==viewport&&web.Visible&&reveals==1&&
                    web.Bounds==window.ClientRectangle&&revealed<14000)result=0;
                window.Close();
            }
        };
        window.Shown+=delegate{timer.Start();};
        Application.Run(window);
        Console.WriteLine("Captured="+captured+" prematureReveal="+early+" reveals="+reveals+" moves="+moves+" frameReady="+frameReady+" exit="+result);
        return result;
    }
}
