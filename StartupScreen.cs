using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

// An opaque native surface is present before WebView2 or the catalog starts.
internal sealed class StartupScreen : Control {
    Bitmap firstFrame;
    readonly Font title=new Font("Segoe UI",24,FontStyle.Bold);
    readonly Font info=new Font("Segoe UI",11,FontStyle.Regular);
    internal StartupScreen(){
        Text="Loading";
        Dock=DockStyle.Fill;
        BackColor=Color.FromArgb(16,47,69);
        SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer|
                 ControlStyles.Opaque|ControlStyles.ResizeRedraw,true);
    }
    protected override void OnSizeChanged(EventArgs args){
        base.OnSizeChanged(args);
        // Finish the new centred frame during the resize, before Windows can
        // present a cropped copy of the previous client area.
        if(IsHandleCreated&&Visible)Refresh();
    }
    internal void Present(Image frame){
        firstFrame=new Bitmap(frame);
        Refresh();
    }
    protected override void OnPaint(PaintEventArgs e){
        var g=e.Graphics;
        if(firstFrame!=null){
            if(firstFrame.Size==ClientSize)g.DrawImageUnscaled(firstFrame,0,0);
            else g.DrawImage(firstFrame,ClientRectangle);
            return;
        }
        g.Clear(BackColor);
        g.SmoothingMode=SmoothingMode.AntiAlias;
        g.TranslateTransform(ClientSize.Width/2f,ClientSize.Height/2f);
        float ratio=g.DpiX/96f;
        g.ScaleTransform(ratio,ratio);
        using(var ring=new Pen(Color.FromArgb(56,96,116),2))
        using(var aqua=new Pen(Color.FromArgb(99,218,196),3))
        using(var white=new Pen(Color.White,3))
        using(var text=new SolidBrush(Color.FromArgb(198,225,234)))
        using(var align=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center}){
            aqua.StartCap=aqua.EndCap=white.StartCap=white.EndCap=LineCap.Round;
            g.DrawEllipse(ring,-48,-98,96,96);
            g.DrawArc(aqua,-48,-98,96,96,-70,95);
            g.DrawEllipse(white,-6,-78,12,12);
            g.DrawLine(white,0,-66,0,-27);
            g.DrawLine(white,-13,-57,13,-57);
            g.DrawArc(aqua,-24,-74,48,47,12,156);
            g.DrawLines(aqua,new[]{new Point(-28,-39),new Point(-24,-46),new Point(-16,-42)});
            g.DrawLines(aqua,new[]{new Point(28,-39),new Point(24,-46),new Point(16,-42)});
            g.ResetTransform();
            var mid=new PointF(ClientSize.Width/2f,ClientSize.Height/2f);
            g.DrawString("Port Atlas 2024",title,Brushes.White,mid.X,mid.Y+44*ratio,align);
            g.DrawString(Text,info,text,mid.X,mid.Y+89*ratio,align);
        }
    }
    protected override void Dispose(bool disposing){
        if(disposing){
            if(firstFrame!=null){firstFrame.Dispose();firstFrame=null;}
            title.Dispose();info.Dispose();
        }
        base.Dispose(disposing);
    }
}
