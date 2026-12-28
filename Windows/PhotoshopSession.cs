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
    /// 只通过本机 Photoshop COM 接口执行随包提供的 JSX。
    internal sealed class PhotoshopSession
    {
        readonly string path;
        string token="";
        internal string Label="",Region="";
        internal System.Drawing.Rectangle? Bounds;
        internal bool Done,Busy;
        internal readonly int Count;
        internal readonly bool Following;

        /// 空路径表示使用 Photoshop 当前活动文档。
        internal PhotoshopSession(string source,int count,bool following=false){
            Following=following;
            if(following)token="watch:0";
            path=source;Count=Math.Max(1,Math.Min(64,count));
        }

        /// 使用单独参数传递原件路径和文档标识，无须拼接脚本文本。
        string Execute(){
            var type=Type.GetTypeFromProgID("Photoshop.Application");
            if(type==null)throw new InvalidOperationException("未找到 Photoshop 桌面版或 COM 接口");
            var script=File.ReadAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Photoshop.jsx"));
            dynamic app=Following ? System.Runtime.InteropServices.Marshal.GetActiveObject("Photoshop.Application")
                                  : Activator.CreateInstance(type);
            try {
                if(token=="")app.BringToFront();
                return Convert.ToString(app.DoJavaScript(script,new object[]{path,token}));
            } finally {System.Runtime.InteropServices.Marshal.ReleaseComObject((object)app);}
        }

        /// PS 确认复制后才传递下一个选框，最后一层完成后清空画布上的指针。
        internal async Task Advance(){
            string result=await Task.Run(Execute);
            if(Following&&result=="wait"){Label=Region="";Bounds=null;return;}
            if(!Following&&result=="done"){Done=true;Label=Region="";return;}
            var fields=result.Split('|');
            if(fields.Length!=4||!Regex.IsMatch(fields[0],Following ? @"^[0-9]+$" : @"^[0-9]+(,[0-9]+){5}$"))
                throw new InvalidOperationException(result.StartsWith("error|")?result.Substring(6):"Photoshop 没有返回图层信息");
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
