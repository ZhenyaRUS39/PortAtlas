using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

// One snapshot keeps the archive root, file IDs and map references in sync.
internal sealed partial class ArchiveIndex {
    internal sealed class Snapshot {
        public string root { get; set; }
        public string version { get; set; }
        public object[][] entries { get; set; }
        public object[][] points { get; set; }
        public object[][] warnings { get; set; }
    }

    internal readonly Snapshot Data;
    internal readonly List<string> Paths = new List<string>();
    internal readonly List<string> Types = new List<string>();
    internal readonly List<int> Inspect = new List<int>();
    internal int FileCount;
    internal byte[] Bytes;
    static JavaScriptSerializer Serializer() {return new JavaScriptSerializer {MaxJsonLength=64000000};}

    ArchiveIndex(Snapshot data) {
        Data=data;
        foreach(var row in data.entries) {
            int parent=(int)row[0];
            string name=(string)row[1];
            if(parent < -1 || parent>=Paths.Count || String.IsNullOrWhiteSpace(name) || name==".." || name=="." ||
               name.IndexOfAny(Path.GetInvalidFileNameChars())>=0) throw new InvalidDataException();
            Paths.Add(parent<0?name:Path.Combine(Paths[parent],name));
            string type=row[2]==null?"dir":parent>=0&&(string)row[3]!=""?(string)row[3]:Path.GetExtension(name).TrimStart('.').ToLowerInvariant();
            Types.Add(type);
            if(row[2]!=null)FileCount++;
        }
    }
    internal static ArchiveIndex Empty() {
        var data=new Snapshot{root="",version="new",entries=new object[0][],points=new object[0][],warnings=new object[0][]};
        var index=new ArchiveIndex(data);
        index.Bytes=Encoding.UTF8.GetBytes(Serializer().Serialize(data));
        return index;
    }
    internal static ArchiveIndex Load(string source) {
        var data=Serializer().Deserialize<Snapshot>(source);
        if(String.IsNullOrEmpty(data.version)||!Path.IsPathRooted(data.root)||data.points==null||data.warnings==null)
            throw new InvalidDataException();
        var index=new ArchiveIndex(data);
        index.Bytes=Encoding.UTF8.GetBytes(source);
        return index;
    }

    // Traverse metadata only. A broken or inaccessible directory aborts the entire
    // operation. Directory junctions and symlinks must not take us outside the archive.
    internal ArchiveIndex Scan(string root,Action<int,string> progress,CancellationToken cancel) {
        var known=new Dictionary<string,int>(StringComparer.OrdinalIgnoreCase);
        for(int i=0;i<Paths.Count;i++)known.Add(Paths[i],i);
        var mapped=Enumerable.Repeat(-1,Paths.Count).ToArray();
        var rows=new List<object[]>();
        var inspect=new List<int>();
        var clock=Stopwatch.StartNew();
        int files=0;
        Action<DirectoryInfo,string,int> walk=null;
        walk=(dir,relative,parent)=>{
            cancel.ThrowIfCancellationRequested();
            var children=dir.GetFileSystemInfos().OrderBy(f=>f.Name.ToLowerInvariant(),StringComparer.Ordinal);
            foreach(var f in children){
                cancel.ThrowIfCancellationRequested();
                if((f.Attributes & FileAttributes.ReparsePoint)!=0)continue;
                var sub=Path.Combine(relative,f.Name);
                int old,id=rows.Count;
                var folder=f as DirectoryInfo;
                object size=folder!=null?null:(object)((FileInfo)f).Length;
                bool matched=known.TryGetValue(sub,out old) && (folder!=null)==(Data.entries[old][2]==null);
                if(matched)mapped[old]=id;
                string tag="";
                if(parent<0 && folder!=null)tag=Country(f.Name);
                if(folder==null && parent>=0 && f.Extension=="")tag=DetectFormat(f.FullName);
                rows.Add(new object[]{parent,f.Name,size,tag});
                if(clock.ElapsedMilliseconds>=150){
                    progress(files,relative);clock.Restart();
                }
                if(folder!=null)walk(folder,sub,id);
                else {
                    files++;
                    if(parent>=0 && f.Extension.Equals(".pdf",StringComparison.OrdinalIgnoreCase)
                       && (long)size>0 && (long)size<=8000000
                       && (!matched||Convert.ToInt64(Data.entries[old][2])!=(long)size)
                       && f.Name.IndexOf("detai",StringComparison.OrdinalIgnoreCase)>=0)
                        inspect.Add(id);
                }
            }
        };
        walk(new DirectoryInfo(root),"",-1);
        if(files==0)throw new InvalidDataException();
        progress(files,"");
        var points=new List<object[]>();
        var changed=new HashSet<int>(inspect);
        foreach(var p in Data.points){
            int dir=mapped[(int)p[0]],oldDoc=(int)p[1];
            if(dir<0 || oldDoc<0)continue;
            int doc=mapped[oldDoc];
            if(doc<0 || changed.Contains(doc) || Convert.ToInt64(rows[doc][2])==0)continue;
            points.Add(new object[]{dir,doc,p[2],p[3],p[4],p[5]});
        }
        var next=new ArchiveIndex(new Snapshot {root=root,version=Guid.NewGuid().ToString("N"),
            entries=rows.ToArray(),points=points.ToArray(),warnings=new object[0][]});
        next.Inspect.AddRange(inspect);
        return next;
    }

    internal void AddCards(string cards) {
        var points=Data.points.ToList();
        var candidates=new HashSet<int>(Inspect);
        foreach(var row in Serializer().Deserialize<object[][]>(cards)){
            int doc=(int)row[0];
            if(!candidates.Remove(doc))throw new InvalidDataException();
            string name=(string)row[1],code=(string)row[2];
            double lat=Convert.ToDouble(row[3]),lon=Convert.ToDouble(row[4]);
            if(name.Length==0||name.Length>120||Math.Abs(lat)>90||Math.Abs(lon)>180||
               !Regex.IsMatch(code,"^([A-Z0-9]{5})?$"))throw new InvalidDataException();
            int dir=(int)Data.entries[doc][0];
            points.Add(new object[]{dir,doc,name,code,lat,lon});
        }
        Data.points=points.ToArray();
    }

    internal void Save(string path,CancellationToken cancel) {
        Bytes=Encoding.UTF8.GetBytes(Serializer().Serialize(Data));
        string temp=path+"."+Data.version+".tmp";
        try {
            cancel.ThrowIfCancellationRequested();
            File.WriteAllBytes(temp,Bytes);
            cancel.ThrowIfCancellationRequested();
            if(File.Exists(path))File.Replace(temp,path,null);
            else File.Move(temp,path);
        } finally {if(File.Exists(temp))File.Delete(temp);}
    }
}
