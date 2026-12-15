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
        var splash=window.Controls[0];
        if(splash.GetType().Name!="StartupScreen")throw new InvalidOperationException("The loading panel must be in front");
        if(splash.Text!="Loading"){Console.WriteLine("Expected Loading as the only startup status");return 1;}
        var web=window.Controls[1];
        var timer=new Timer{Interval=40};
        bool captured=false,early=false;
        long revealed=-1;
        int result=1;
        timer.Tick+=delegate{
            if(clock.ElapsedMilliseconds>15000){Console.WriteLine("Launch timeout");timer.Stop();window.Close();return;}
            if(!splash.IsDisposed){
                if(!splash.Visible||window.Controls[0]!=splash||!splash.Bounds.Equals(window.ClientRectangle))early=true;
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
                if(captured&&!early&&window.Controls[0]==web&&web.Visible&&revealed<14000)result=0;
                window.Close();
            }
        };
        window.Shown+=delegate{timer.Start();};
        Application.Run(window);
        Console.WriteLine("Captured="+captured+" prematureReveal="+early+" exit="+result);
        return result;
    }
}
