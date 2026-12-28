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
        ToolPanel prompt;
        Forms.Form picker;
        IntPtr target,style;
        uint pid;
        Rect previous;
        WindowState state;
        bool active,showing;
        int generation;
        IntPtr Handle=>new WindowInteropHelper(host).Handle;

        /// 提供随时可用的系统托盘退出入口。
        internal Overlay(Player window,WebView2CompositionControl view)
        {
            host=window;page=view;
            tray=new Forms.NotifyIcon {Icon=Icon.ExtractAssociatedIcon(Forms.Application.ExecutablePath),
                Text="CursorFlock · 双击返回播放器",ContextMenuStrip=new Forms.ContextMenuStrip()};
            tray.ContextMenuStrip.Items.Add("重新框选",null,(s,e)=>Begin());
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
            generation++;active=true;tray.Visible=true;
            host.Hide();timer.Stop();CloseTools();
            var rect=Forms.Screen.FromPoint(Forms.Cursor.Position).WorkingArea;
            prompt=new ToolPanel(new Rectangle(rect.Left+rect.Width/2-256,rect.Top+32,512,112));
            prompt.Controls.Add(new Forms.Label {Text="先切到目标软件，再选模式并拖出范围。双击托盘图标返回。",
                TextAlign=ContentAlignment.MiddleCenter,Bounds=new Rectangle(4,4,504,48)});
            AddButton("仅鼠标群",50,()=>Pick(false));
            AddButton("鼠标和素材",199,()=>Pick(true));
            AddButton("取消",348,Return);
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
                if(area.Width<96||area.Height<96)return;
                var r=p.RectangleToScreen(area);
                r.Intersect(Forms.Screen.FromPoint(p.PointToScreen(start)).Bounds);
                if(r.Width>=96&&r.Height>=96)Present(r,material);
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
                await page.ExecuteScriptAsync(material?"window.Flock.overlay('material')":"window.Flock.overlay('pointers')");
                if(version!=generation)return;
                showing=true;host.Opacity=1;timer.Start();Refresh();
            } catch(Exception){if(version==generation)Return();}
        }

        /// 仅比较目标进程和前台进程，切换软件时自动隐藏。
        void Refresh()
        {
            if(!showing)return;
            if(!IsWindow(target)){Return();return;}
            GetWindowThreadProcessId(GetForegroundWindow(),out uint current);
            if(current==pid){if(!host.IsVisible)host.Show();}
            else if(host.IsVisible)host.Hide();
        }

        /// 不论处于设置、框选或播放阶段，均可恢复播放器。
        internal void Return()
        {
            if(!active)return;
            generation++;timer.Stop();active=showing=false;tray.Visible=false;
            CloseTools();host.Hide();host.Topmost=false;host.ShowActivated=true;
            host.Layout(false);SetStyle(Handle,-20,style);
            host.Left=previous.Left;host.Top=previous.Top;host.Width=previous.Width;host.Height=previous.Height;
            host.WindowState=state;host.Opacity=1;
            host.Send(new {action="restore"});host.Show();host.Activate();
        }

        /// 释放临时设置窗口，不关闭外部应用。
        void CloseTools(){prompt?.Dispose();prompt=null;picker?.Dispose();picker=null;}

        /// 进程退出时清理托盘和定时器。
        public void Dispose(){generation++;timer.Stop();CloseTools();tray.Dispose();}
    }
}
