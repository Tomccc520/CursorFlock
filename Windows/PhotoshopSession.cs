/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
using System;
using System.IO;
using System.Threading.Tasks;
using System.Text.RegularExpressions;

namespace CursorFlock
{
    /// 只通过本机 Adobe 软件的 COM 接口执行随包提供的 JSX。
    internal sealed class PhotoshopSession
    {
        readonly string path;
        string token="";
        internal string PlaybackMode="";
        internal string Label="",Region="",Preview="";
        internal System.Drawing.Rectangle? Bounds;
        internal bool Done,Busy;
        internal readonly int Count;
        internal readonly bool Following, Illustrator, Team;

        /// 空路径表示使用目标软件的当前活动文档。
        internal PhotoshopSession(string source,int count,bool following=false,bool illustrator=false,bool team=false){
            Illustrator=illustrator;
            Team=team;
            Following=following;
            if(following)token="watch:0";
            path=source;Count=Math.Max(1,Math.Min(64,count));
        }

        /// 使用单独参数传递原件路径和文档标识，无须拼接脚本文本。
        string Execute(){
            string name=Illustrator?"Illustrator":"Photoshop";
            string prog=name+".Application";
            var type=Type.GetTypeFromProgID(prog);
            if(type==null)throw new InvalidOperationException("未找到 "+name+" 桌面版或 COM 接口");
            var script=File.ReadAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,Illustrator&&!Following?"IllustratorReplay.jsx":name+".jsx"));
            dynamic app=Following ? System.Runtime.InteropServices.Marshal.GetActiveObject(prog)
                                  : Activator.CreateInstance(type);
            try {
                if(Illustrator)return Convert.ToString(app.DoJavaScript(script,Following?new object[]{token}:new object[]{path,token}));
                if(token=="")app.BringToFront();
                // 只允许已建立的协作副本使用播放器时间轴，跟随模式始终只读。
                bool movie=Team&&!Following&&token!=""&&(PlaybackMode=="prepare"||PlaybackMode=="player");
                string mode=movie?PlaybackMode:Team?"team":"precise";
                return Convert.ToString(app.DoJavaScript(script,new object[]{path,token,mode}));
            } finally {System.Runtime.InteropServices.Marshal.ReleaseComObject((object)app);}
        }

        /// 只读取 PS 确认的本机已保存 PSD，失败则继续使用原生图层显示。
        string PreviewData(string encoded){
            try {
                string file=Uri.UnescapeDataString(encoded);
                if(!Regex.IsMatch(file,@"^[A-Za-z]:[\\/]")||!file.EndsWith(".psd",StringComparison.OrdinalIgnoreCase))return "";
                var info=new FileInfo(file);
                if(!String.IsNullOrEmpty(path)&&!String.Equals(info.FullName,Path.GetFullPath(path),StringComparison.OrdinalIgnoreCase))return "";
                if((info.Attributes&FileAttributes.ReparsePoint)!=0||info.Length>32*1024*1024||
                   new DriveInfo(info.FullName.Substring(0,3)).DriveType==DriveType.Network)return "";
                var data=File.ReadAllBytes(file);
                if(data.Length<26||data[0]!=56||data[1]!=66||data[2]!=80||data[3]!=83)return "";
                return Convert.ToBase64String(data);
            }catch(Exception){return "";}
        }

        /// PS 确认复制后才传递下一个选框，最后一层完成后清空画布上的指针。
        internal async Task Advance(){
            Preview="";
            string result=await Task.Run(Execute);
            if(Following&&result=="wait"){Label=Region="";Bounds=null;return;}
            if(!Following&&result=="done"){Done=true;Label=Region="";return;}
            var fields=result.Split('|');
            bool first=Team&&!Following&&!Illustrator&&token==""&&fields.Length==5;
            if((fields.Length!=4&&!first)||!Regex.IsMatch(fields[0],Following ? @"^[0-9]+$" : Illustrator ? @"^[0-9]+(,[0-9]+){3,514}$" : @"^[0-9]+(,[0-9]+){5,2564}$"))
                throw new InvalidOperationException(result.StartsWith("error|")?result.Substring(6):"设计软件没有返回有效的定位信息");
            if(first)Preview=await Task.Run(()=>PreviewData(fields[4]));
            var area=fields[3].Split(',');
            Bounds=null;
            if(area.Length==4&&int.TryParse(area[0],out int x)&&int.TryParse(area[1],out int y)
                    &&int.TryParse(area[2],out int w)&&int.TryParse(area[3],out int h)){
                var rect=new System.Drawing.Rectangle(x,y,w,h);
                if(w>0&&h>0&&System.Windows.Forms.Screen.FromRectangle(rect).Bounds.Contains(rect))Bounds=rect;
            }
            token=Following ? "watch:"+fields[0] : fields[0];Label=Uri.UnescapeDataString(fields[1]);Region=fields[2];
        }
    }
}
