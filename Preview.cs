using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Xml;
using System.Xml.Linq;
using System.Windows.Forms;
using System.Threading;

internal static class Preview {
    public static MemoryStream Jpeg(string file,int limit) {
        var output=new MemoryStream();
        using(var src=Image.FromFile(file,false)) {
            double scale=Math.Min(1,(double)limit/Math.Max(src.Width,src.Height));
            using(var dst=new Bitmap(Math.Max(1,(int)(scale*src.Width)),Math.Max(1,(int)(scale*src.Height)))) {
                using(Graphics g=Graphics.FromImage(dst)) {
                    g.Clear(Color.White);
                    g.InterpolationMode=InterpolationMode.HighQualityBilinear;
                    g.DrawImage(src,0,0,dst.Width,dst.Height);
                }
                dst.Save(output,ImageFormat.Jpeg);
            }
        }
        output.Position=0; return output;
    }
    static IEnumerable<XElement> Elements(ZipArchive z,string path,string local,int max) {
        var entry=z.GetEntry(path);
        if(entry==null)yield break;
        using(var s=entry.Open())
        using(var reader=XmlReader.Create(s,new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=90000000})) {
            int count=0;
            while(reader.Read()){
                if(reader.NodeType!=XmlNodeType.Element||reader.LocalName!=local)continue;
                using(var sub=reader.ReadSubtree())yield return XElement.Load(sub);
                if(++count>=max)yield break;
            }
        }
    }
    static string Text(XElement item,string local) {
        return string.Concat(item.Descendants().Where(x=>x.Name.LocalName==local).Select(x=>x.Value));
    }
    public static IEnumerable<string[]> Spreadsheet(ZipArchive z,int max) {
        var shared=Elements(z,"xl/sharedStrings.xml","si",400000).Select(x=>Text(x,"t")).ToList();
        foreach(var r in Elements(z,"xl/worksheets/sheet1.xml","row",max)){
            var row=new List<string>();
            foreach(var cell in r.Elements().Where(x=>x.Name.LocalName=="c").Take(60)){
                int col=0;
                foreach(char c in (string)cell.Attribute("r")??"") {
                    if(c<'A'||c>'Z')break;
                    col=col*26+c-'A'+1;
                }
                while(row.Count<col-1&&row.Count<60)row.Add("");
                string raw=Text(cell,"v"),type=(string)cell.Attribute("t");
                int index;
                row.Add(type=="s"&&int.TryParse(raw,out index)&&index>=0&&index<shared.Count?shared[index]:type=="inlineStr"?Text(cell,"t"):raw);
            }
            yield return row.ToArray();
        }
    }
    public static object Read(string path,string ext) {
        if(ext=="rtf"){
            string text=null;
            var thread=new Thread(new ThreadStart(delegate {
                try { using(var box=new RichTextBox{DetectUrls=false}) {box.LoadFile(path);text=box.Text;} }
                catch(Exception){}
            }));
            thread.SetApartmentState(ApartmentState.STA);
            thread.Start();thread.Join();
            if(text==null)throw new IOException();
            return new{text=text};
        }
        using(ZipArchive z=ZipFile.OpenRead(path)){
            if(ext=="zip")return new{files=z.Entries.Take(2000).Select(x=>new object[]{x.FullName,x.Length}).ToArray(),total=z.Entries.Count};
            if(ext=="xlsx"||ext=="ods") {
                var rows=new List<string[]>();
                if(ext=="xlsx"){
                    rows.AddRange(Spreadsheet(z,501));
                } else {
                    foreach(var r in Elements(z,"content.xml","table-row",501)){
                        var row=new List<string>();
                        foreach(var c in r.Elements().Take(60)) {
                            int repeat=(int?)c.Attributes().FirstOrDefault(a=>a.Name.LocalName=="number-columns-repeated")??1;
                            for(int i=0;i<repeat&&row.Count<60;i++)row.Add(c.Value);
                        }
                        rows.Add(row.ToArray());
                    }
                }
                return new{rows=rows.Take(500).ToArray()};
            }
            var lines=new List<string>();
            if(ext=="pptx"){
                for(int i=1;i<500&&z.GetEntry("ppt/slides/slide"+i+".xml")!=null;i++){
                    lines.Add("\n— "+i+" —");
                    lines.AddRange(Elements(z,"ppt/slides/slide"+i+".xml","p",1000).Select(x=>Text(x,"t")));
                }
            } else if(ext=="odt"||ext=="docx"){
                bool odt=ext=="odt";
                lines.AddRange(Elements(z,odt?"content.xml":"word/document.xml","p",20000).Select(x=>odt?x.Value:Text(x,"t")));
            } else throw new IOException();
            return new{text=string.Join("\n",lines)};
        }
    }
}
