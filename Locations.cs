using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

internal sealed partial class ArchiveIndex {
    static Dictionary<string,string> countries;
    internal static void SetCountries(string json) {
        countries=Serializer().Deserialize<Dictionary<string,string>>(json);
    }
    static string Key(string value) {
        return Regex.Replace(value.ToLowerInvariant().Normalize(NormalizationForm.FormD),"[^a-z0-9]","");
    }
    static string Country(string name) {
        string code;
        return countries.TryGetValue(Key(name),out code)?code:"--";
    }
    // Some diagrams and documents have no extension. Identify their preview type
    // without changing the name or launching a program.
    static string DetectFormat(string path) {
        try {
            var bytes=new byte[96];
            int n;
            using(var s=File.OpenRead(path))n=s.Read(bytes,0,bytes.Length);
            string head=Encoding.ASCII.GetString(bytes,0,n);
            if(head.StartsWith("%PDF-"))return "pdf";
            if(head.StartsWith("RIFF")&&head.IndexOf("WEBP")==8)return "webp";
            if(head.StartsWith("PK")&&head.Contains("application/vnd.oasis.opendocument.text"))return "odt";
        }catch(IOException){}catch(UnauthorizedAccessException){}
        return "";
    }

    sealed class Location {
        public string Code;
        public double Lat,Lon;
        public double Distance(double lat,double lon) {
            const double r=Math.PI/180;
            double x=Math.Sin((Lat-lat)*r/2),y=Math.Sin((Lon-lon)*r/2);
            return 12742*Math.Asin(Math.Sqrt(Math.Min(1,x*x+Math.Cos(lat*r)*Math.Cos(Lat*r)*y*y)));
        }
    }
    static double Degrees(string d,string m,string dir) {
        return (int.Parse(d)+int.Parse(m)/60.0)*((dir=="W"||dir=="S")?-1:1);
    }
    // Read only a local copy of the UN/LOCODE table. A missing or unsupported
    // workbook must never prevent browsing the rest of the archive.
    internal void CompareLocations(CancellationToken cancel) {
        string file=null;
        for(int i=0;i<Paths.Count;i++){
            if(Types[i]=="xlsx"&&Paths[i].EndsWith("UNLOCODE CodeList.xlsx",StringComparison.OrdinalIgnoreCase)){
                file=Path.Combine(Data.root,Paths[i]);break;
            }
        }
        if(file==null)return;
        var byCode=new Dictionary<string,Location>();
        var ports=new Dictionary<string,Location>();
        var pattern=new Regex(@"^(\d\d)([0-5]\d)([NS]) (\d\d\d)([0-5]\d)([EW])$");
        try {
            using(var z=ZipFile.OpenRead(file)){
                foreach(var row in Preview.Spreadsheet(z,250000)){
                    cancel.ThrowIfCancellationRequested();
                    if(row.Length<11||row[1].Length!=2||row[2].Length!=3)continue;
                    var m=pattern.Match(row[10]);
                    if(!m.Success)continue;
                    var g=m.Groups;
                    var item=new Location{Code=row[1]+row[2],
                        Lat=Degrees(g[1].Value,g[2].Value,g[3].Value),
                        Lon=Degrees(g[4].Value,g[5].Value,g[6].Value)};
                    if(Math.Abs(item.Lat)>90||Math.Abs(item.Lon)>180)continue;
                    byCode[item.Code]=item;
                    if(!row[7].StartsWith("1"))continue;
                    foreach(string name in new[]{row[3],row[4]}){
                        string key=row[1]+Key(name);
                        if(key.Length==2)continue;
                        Location old;
                        if(ports.TryGetValue(key,out old)&&(old==null||old.Code!=item.Code))ports[key]=null;
                        else ports[key]=item;
                    }
                }
            }
        }catch(IOException){return;}catch(InvalidDataException){return;}
        catch(System.Xml.XmlException){return;}catch(UnauthorizedAccessException){return;}
        var marked=new HashSet<int>();
        var notes=new List<object[]>();
        var points=new List<object[]>(Data.points);
        foreach(var p in Data.points) {
            int dir=(int)p[0];
            marked.Add(dir);
            if((string)Data.entries[dir][1]=="FaP")marked.Add((int)Data.entries[dir][0]);
            Location loc;
            if(!byCode.TryGetValue((string)p[3],out loc))continue;
            double distance=loc.Distance(Convert.ToDouble(p[4]),Convert.ToDouble(p[5]));
            if(distance>150)notes.Add(new object[]{p[1],loc.Lat,loc.Lon,(int)Math.Round(distance)});
        }
        for(int i=0;i<Paths.Count;i++){
            int parent=(int)Data.entries[i][0];
            if(parent<0||Types[i]!="dir"||marked.Contains(i)||(int)Data.entries[parent][0]>=0)continue;
            string name=(string)Data.entries[i][1];
            Location loc;
            if(ports.TryGetValue((string)Data.entries[parent][3]+Key(name),out loc)&&loc!=null)
                points.Add(new object[]{i,-1,name,loc.Code,loc.Lat,loc.Lon});
        }
        Data.points=points.ToArray();
        Data.warnings=notes.ToArray();
    }
}
