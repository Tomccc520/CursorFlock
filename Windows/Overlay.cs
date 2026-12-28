/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Wpf;
using Forms=System.Windows.Forms;
using Point=System.Drawing.Point;

namespace CursorFlock
{
    /// 仅用于设定展示范围。窗口不抢走目标软件的输入焦点。
    internal sealed class ToolPanel : Forms.Form
    {
        protected override bool ShowWithoutActivation => true;
        protected override Forms.CreateParams CreateParams {
            get {var p=base.CreateParams;p.ExStyle|=0x08000000;return p;}
        }
        /// 阻止按钮按下时激活窗口，保持前台应用身份不变。
        protected override void WndProc(ref Forms.Message m)
        {
            if(m.Msg==0x21){m.Result=(IntPtr)3;return;}
            base.WndProc(ref m);
        }
        /// 在虚拟桌面中按指定像素范围显示设置条或框选辅助层。
        public ToolPanel(Rectangle frame)
        {
            FormBorderStyle=Forms.FormBorderStyle.None;
            StartPosition=Forms.FormStartPosition.Manual;
            Bounds=frame;TopMost=true;ShowInTaskbar=false;DoubleBuffered=true;
            BackColor=Color.FromArgb(29,30,39);ForeColor=Color.White;
            Font=new Font("Microsoft YaHei UI",10);
        }
    }

    internal sealed class Overlay : IDisposable
    {
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
        [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
        [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetStyle(IntPtr hwnd,int field);
        [DllImport("user32.dll",EntryPoint="SetWindowLongPtrW")] static extern IntPtr SetStyle(IntPtr hwnd,int field,IntPtr style);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
        readonly Player host;
        readonly WebView2CompositionControl page;
        readonly DispatcherTimer timer=new DispatcherTimer {Interval=TimeSpan.FromMilliseconds(120)};
        readonly Forms.NotifyIcon tray;
        ToolPanel prompt,exitPanel;
        Forms.Form picker;
        IntPtr target,style;
        uint pid;
        Rect previous;
        WindowState state;
        bool active,showing,videoVisible;
        internal bool Photoshop,Following,Illustrator,VideoEditor;
        internal bool Active=>active;

        /// 检查是否为当前 Photoshop 进程，不读取窗口标题和文档内容。
        internal bool AdobeFront(){
            if(Illustrator&&(!showing||!host.IsVisible))return false;
            GetWindowThreadProcessId(GetForegroundWindow(),out uint current);
            if(current==0 || (active && current!=pid))return false;
            try{
                using(var app=System.Diagnostics.Process.GetProcessById((int)current))
                    return app.ProcessName.Equals(Illustrator?"Illustrator":"Photoshop",StringComparison.OrdinalIgnoreCase);
            }catch(ArgumentException){return false;}
        }
        Rectangle? automaticRect;
        bool manual;
        /// 新的 PS 图层到达后，重新对准当前可见画布，不调用系统鼠标。
        internal void AlignPhotoshop(Rectangle r){
            if(manual||automaticRect==r)return;
            automaticRect=r;
            if(!showing)return;
            SetWindowPos(Handle,(IntPtr)(-1),r.X,r.Y,r.Width,r.Height,0x30);
            var bounds=Forms.Screen.FromRectangle(r).WorkingArea;
            exitPanel.Location=new Point(r.Right-34,r.Top-34>=bounds.Top?r.Top-34:r.Top+4);
        }
        internal Action OnFinish;
        internal bool CanAdvance {
            get {
                GetWindowThreadProcessId(GetForegroundWindow(),out uint current);
                return showing && host.IsVisible && current==pid && Photoshop;
            }
        }
        int generation;
        IntPtr Handle=>new WindowInteropHelper(host).Handle;

        /// 提供随时可用的系统托盘退出入口。
        internal Overlay(Player window,WebView2CompositionControl view)
        {
            host=window;page=view;
            tray=new Forms.NotifyIcon {Icon=Icon.ExtractAssociatedIcon(Forms.Application.ExecutablePath),
                Text="CursorFlock · 双击返回播放器",ContextMenuStrip=new Forms.ContextMenuStrip()};
            tray.ContextMenuStrip.Items.Add("重新框选",null,(s,e)=>{manual=Photoshop;Begin();});
            tray.ContextMenuStrip.Items.Add("返回播放器",null,(s,e)=>Return());
            tray.ContextMenuStrip.Items.Add("退出",null,(s,e)=>host.Close());
            tray.DoubleClick+=(s,e)=>Return();
            timer.Tick+=(s,e)=>Refresh();
        }

        /// 隐藏播放器，目标应用由用户切换和选择。
        internal void Begin()
        {
            if(!active){
                state=host.WindowState;
                host.WindowState=WindowState.Normal;
                previous=new Rect(host.Left,host.Top,host.Width,host.Height);
                style=GetStyle(Handle,-20);
            }
            generation++;active=true;showing=false;tray.Visible=true;
            tray.ContextMenuStrip.Items[0].Visible=!Following||Illustrator;
            host.Hide();timer.Stop();CloseTools();
            if(Photoshop&&automaticRect.HasValue&&!manual){
                target=GetForegroundWindow();
                GetWindowThreadProcessId(target,out pid);
                try {
                    using(var app=System.Diagnostics.Process.GetProcessById((int)pid))
                        if(app.ProcessName.Equals("Photoshop",StringComparison.OrdinalIgnoreCase)){
                            Present(automaticRect.Value,false);return;
                        }
                } catch(ArgumentException){}
            }
            if(Following&&!Illustrator){Return();return;}
            var rect=Forms.Screen.FromPoint(Forms.Cursor.Position).WorkingArea;
            prompt=new ToolPanel(new Rectangle(rect.Left+rect.Width/2-256,rect.Top+32,512,112));
            prompt.Controls.Add(new Forms.Label {Text=VideoEditor?"切到剪映或 CapCut，框选完整时间轴，从 0 秒到最后片段末尾，排除标尺和轨道名。":Illustrator?"切到 Illustrator，框选整个绘图区（含灰色区域），排除标尺、工具栏和面板。":Photoshop?"切到 Photoshop，框选新的空白画布。点 × 停止联动。":"先切到目标软件，再选模式并拖出范围。双击托盘图标返回。",
                TextAlign=ContentAlignment.MiddleCenter,Bounds=new Rectangle(4,4,504,48)});
            if(VideoEditor)AddButton("框选时间轴",90,()=>Pick(false));
            else if(Illustrator)AddButton("框选 AI 工作区",90,()=>Pick(false));
            else if(Photoshop)AddButton("框选 PS 画布",90,()=>Pick(false));
            else {
                AddButton("仅鼠标群",13,()=>Pick(false));
                AddButton("鼠标和素材",137,()=>Pick(true));
            }
            AddButton("取消",261,Return);
            AddButton("关闭软件",385,host.Close);
            prompt.Show();
        }

        /// 设置条按钮只用于选择本次悬浮方式。
        void AddButton(string caption,int x,Action click)
        {
            var button=new Forms.Button {Text=caption,Bounds=new Rectangle(x,58,114,36),
                FlatStyle=Forms.FlatStyle.Flat,BackColor=Color.FromArgb(62,60,88)};
            button.Click+=(s,e)=>click();
            prompt.Controls.Add(button);
        }

        /// 拖动时仅显示半透明辅助框，不采集任何屏幕像素。
        void Pick(bool material)
        {
            target=GetForegroundWindow();
            GetWindowThreadProcessId(target,out pid);
            if(pid==0||pid==System.Diagnostics.Process.GetCurrentProcess().Id){System.Media.SystemSounds.Beep.Play();return;}
            if(Photoshop||Illustrator||VideoEditor){
                try {
                    using(var app=System.Diagnostics.Process.GetProcessById((int)pid)){
                        bool valid=VideoEditor
                            ? app.ProcessName.Equals("CapCut",StringComparison.OrdinalIgnoreCase)||app.ProcessName.Equals("JianyingPro",StringComparison.OrdinalIgnoreCase)
                            : app.ProcessName.Equals(Illustrator?"Illustrator":"Photoshop",StringComparison.OrdinalIgnoreCase);
                        if(!valid){System.Media.SystemSounds.Beep.Play();return;}
                    }
                } catch(ArgumentException){return;}
            }
            manual=Photoshop;
            CloseTools();
            var p=picker=new Forms.Form {FormBorderStyle=Forms.FormBorderStyle.None,ShowInTaskbar=false,
                StartPosition=Forms.FormStartPosition.Manual,Bounds=Forms.SystemInformation.VirtualScreen,
                TopMost=true,Opacity=.27,BackColor=Color.Black,Cursor=Forms.Cursors.Cross,KeyPreview=true};
            var start=Point.Empty;
            var area=Rectangle.Empty;
            p.KeyDown+=(s,e)=>{if(e.KeyCode==Forms.Keys.Escape)Return();};
            p.MouseDown+=(s,e)=>{if(e.Button==Forms.MouseButtons.Right){Return();return;} start=e.Location;p.Capture=true;};
            p.MouseMove+=(s,e)=>{
                if(!p.Capture||e.Button!=Forms.MouseButtons.Left)return;
                area=Rectangle.FromLTRB(Math.Min(start.X,e.X),Math.Min(start.Y,e.Y),Math.Max(start.X,e.X),Math.Max(start.Y,e.Y));
                p.Invalidate();
            };
            p.Paint+=(s,e)=>{e.Graphics.DrawRectangle(Pens.White,area);};
            p.MouseUp+=(s,e)=>{
                p.Capture=false;
                if(area.Width<96||area.Height<(VideoEditor?24:96))return;
                var r=p.RectangleToScreen(area);
                r.Intersect(Forms.Screen.FromPoint(p.PointToScreen(start)).Bounds);
                if(r.Width>=96&&r.Height>=(VideoEditor?24:96))Present(r,material);
            };
            p.Show();p.Activate();
        }

        /// 播放时仅保留透明画布，设为置顶、无激活、鼠标穿透。
        async void Present(Rectangle r,bool material)
        {
            int version=generation;
            CloseTools();
            try {
                host.Layout(true);
                host.ShowActivated=false;host.Topmost=true;
                SetStyle(Handle,-20,(IntPtr)(GetStyle(Handle,-20).ToInt64()|0x08000020L));
                if(!SetWindowPos(Handle,(IntPtr)(-1),r.X,r.Y,r.Width,r.Height,0x30)) {Return();return;}
                await page.ExecuteScriptAsync(VideoEditor?"window.Flock.overlay('cut')":material?"window.Flock.overlay('material')":"window.Flock.overlay('pointers')");
                if(version!=generation)return;
                // 独立按钮优先放在选区外，画布继续透传鼠标操作。
                var bounds=Forms.Screen.FromRectangle(r).WorkingArea;
                int y=r.Top-34>=bounds.Top?r.Top-34:Math.Max(r.Top,bounds.Top)+4;
                exitPanel=new ToolPanel(new Rectangle(Math.Min(r.Right,bounds.Right)-34,y,30,30));
                var exit=new Forms.Button {Text="✕",AccessibleName="关闭悬浮，返回播放器",Dock=Forms.DockStyle.Fill,
                    FlatStyle=Forms.FlatStyle.Flat};
                exit.Click+=(s,e)=>Return();
                exitPanel.Controls.Add(exit);
                videoVisible=true;showing=true;host.Opacity=1;timer.Start();Refresh();
            } catch(Exception){if(version==generation)Return();}
        }

        /// 仅比较目标进程和前台进程，切换软件时自动隐藏。
        void Refresh()
        {
            if(!showing)return;
            if(!IsWindow(target)){Return();return;}
            GetWindowThreadProcessId(GetForegroundWindow(),out uint current);
            if(VideoEditor&&videoVisible!=(current==pid)){
                videoVisible=current==pid;
                host.Send(new {action="cutFocus",visible=videoVisible});
            }
            if(current==pid){
                if(!host.IsVisible)host.Show();
                if(!exitPanel.Visible)exitPanel.Show();
            } else {if(host.IsVisible)host.Hide();exitPanel.Hide();}
        }

        /// 不论处于设置、框选或播放阶段，均可恢复播放器。
        internal void Return()
        {
            if(!active)return;
            generation++;timer.Stop();active=showing=false;tray.Visible=false;
            Photoshop=manual=Following=Illustrator=VideoEditor=false;automaticRect=null;OnFinish?.Invoke();
            if(!host.IsLoaded)return;
            CloseTools();host.Hide();host.Topmost=false;host.ShowActivated=true;
            host.Layout(false);SetStyle(Handle,-20,style);
            host.Left=previous.Left;host.Top=previous.Top;host.Width=previous.Width;host.Height=previous.Height;
            host.WindowState=state;host.Opacity=1;
            host.Send(new {action="restore"});host.Show();host.Activate();
        }

        /// 释放临时设置窗口，不关闭外部应用。
        void CloseTools(){exitPanel?.Dispose();exitPanel=null;prompt?.Dispose();prompt=null;picker?.Dispose();picker=null;}

        /// 进程退出时清理托盘和定时器。
        public void Dispose(){generation++;timer.Stop();CloseTools();tray.Dispose();}
    }
}
