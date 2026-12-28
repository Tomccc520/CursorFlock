/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
using System;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;

namespace CursorFlock
{
    internal sealed class Player : Window
    {
        readonly WebView2CompositionControl page = new WebView2CompositionControl();
        readonly DockPanel title = new DockPanel { Height = 32 };
        readonly DispatcherTimer timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(200) };
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 80*1024*1024 };
        readonly string[] args;
        const string home = "https://cursorflock.invalid/index.html";
        const int Limit = 32*1024*1024;
        readonly UTF8Encoding utf = new UTF8Encoding(false,true);
        FileStream input;
        string tail = "";
        Decoder decoder;
        Overlay overlay;

        /// 从独立的桌面进程启动，不在系统中注册文件关联。
        [STAThread] static void Main(string[] args)
        {
            var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
            app.Run(new Player(args));
        }

        /// 初始化播放器，透明窗口可原地切换展示方式，无需重新加载任务。
        Player(string[] options)
        {
            args = options;
            Title = "CursorFlock";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            Width = Math.Min(1210,SystemParameters.WorkArea.Width-24);
            Height = Math.Min(852,SystemParameters.WorkArea.Height-24);
            Layout(false);
            var area = new DockPanel();
            DockPanel.SetDock(title,Dock.Top);
            area.Children.Add(title);
            area.Children.Add(page);
            Content = area;
            AddButton("✕", "关闭", Close);
            AddButton("□", "最大化或还原", ToggleSize);
            AddButton("—", "最小化", ()=>WindowState=WindowState.Minimized);
            title.Children.Add(new TextBlock {Text="CursorFlock",Foreground=Brushes.LightGray,Margin=new Thickness(14,7,0,0)});
            title.Background=Brushes.Transparent;
            title.MouseLeftButtonDown += (s,e)=>{ if(e.ClickCount==2) ToggleSize(); else DragMove(); };
            if(Array.IndexOf(args,"--overlay")>=0){Opacity=0;ShowActivated=false;}
            Loaded += Initialize;
            timer.Tick += (s,e)=>ReadMore(false);
            Closed += (s,e)=>{ Stop(); overlay?.Dispose(); page.Dispose(); };
        }

        /// 标题栏控件不占用网页画布的点击区域。
        void AddButton(string label,string tip,Action action)
        {
            var b=new Button { Content=label, ToolTip=tip, Width=44, Background=Brushes.Transparent,
                Foreground=Brushes.LightGray,BorderThickness=new Thickness(0) };
            b.Click+=(s,e)=>action();
            DockPanel.SetDock(b,Dock.Right);
            title.Children.Add(b);
        }

        /// 切换普通窗口和最大化状态。
        void ToggleSize() => WindowState=WindowState==WindowState.Maximized?WindowState.Normal:WindowState.Maximized;

        /// 悬浮时移除系统尺寸限制、背景、标题栏和缩放手柄。
        internal void Layout(bool floating)
        {
            title.Visibility=floating?Visibility.Collapsed:Visibility.Visible;
            MinWidth=floating?1:Math.Min(800,SystemParameters.WorkArea.Width-24);
            MinHeight=floating?1:Math.Min(600,SystemParameters.WorkArea.Height-24);
            ResizeMode=floating?ResizeMode.NoResize:ResizeMode.CanResizeWithGrip;
            Background=floating?Brushes.Transparent:new SolidColorBrush(Color.FromRgb(21,22,26));
        }

        /// 只允许内置入口使用消息通道，禁止新窗口、远程导航和外部权限请求。
        async void Initialize(object sender,RoutedEventArgs e)
        {
            try {
                string cache=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"CursorFlock","WebView");
                var environment=await CoreWebView2Environment.CreateAsync(null,cache);
                page.DefaultBackgroundColor=System.Drawing.Color.Transparent;
                await page.EnsureCoreWebView2Async(environment);
                var core=page.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.AreBrowserAcceleratorKeysEnabled=false;
                core.Settings.IsZoomControlEnabled=false;
                core.Settings.AreDevToolsEnabled=false;
                core.NavigationStarting+=(o,a)=>a.Cancel=a.Uri!=home;
                core.NewWindowRequested+=(o,a)=>a.Handled=true;
                core.PermissionRequested+=(o,a)=>a.State=CoreWebView2PermissionState.Deny;
                core.WebMessageReceived+=Message;
                overlay=new Overlay(this, page);
                // 将离线资源映射到专用虚拟域，避免中文路径和空格影响来源校验。
                core.SetVirtualHostNameToFolderMapping("cursorflock.invalid",Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"web"),
                    CoreWebView2HostResourceAccessKind.Deny);
                core.Navigate(home);
            } catch(Exception error) {
                MessageBox.Show("无法启动播放器。请检查 Microsoft Edge WebView2 运行时，也可用浏览器打开 web/index.html。\n"+error.Message,Title);
                Close();
            }
        }

        /// 通过 JSON 传值，记录中的内容不会作为脚本执行。
        internal void Send(object data) => page.CoreWebView2.PostWebMessageAsJson(json.Serialize(data));

        /// 解析命令行参数，支持 MCP 的后台唤起、拖入的文件和长图示例。
        void Start()
        {
            int i=Array.IndexOf(args,"--record");
            if(i>=0 && i+1<args.Length) Open(args[i+1]);
            else if(Array.IndexOf(args,"--long-demo")>=0) Send(new {action="demo"});
            else if(args.Length>0 && !args[0].StartsWith("--")) Open(args[0]);
            if(Array.IndexOf(args,"--overlay")>=0) overlay.Begin();
        }

        /// 只把两个内置站点交给系统浏览器，打开失败时继续播放当前任务。
        void OpenProjectLink(string id)
        {
            string address;
            switch(id) {
                case "author": address="https://www.tomda.top/";break;
                case "repository": address="https://github.com/Tomccc520/CursorFlock";break;
                default:return;
            }
            try {
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(address) {UseShellExecute=true});
            } catch(System.ComponentModel.Win32Exception) {
                MessageBox.Show("请在浏览器打开 "+address,Title);
            }
        }

        /// 仅响应本地页面的白名单消息，保存和读取都使用用户主动选择的路径。
        void Message(object sender,CoreWebView2WebMessageReceivedEventArgs e)
        {
            if(e.Source!=home)return;
            try {
                var msg=json.Deserialize<System.Collections.Generic.Dictionary<string,string>>(e.WebMessageAsJson);
                switch(msg["action"]) {
                    case "ready": Start();break;
                    case "stop": Stop();break;
                    case "projectLink":
                        if(msg.TryGetValue("id",out var id)) OpenProjectLink(id);
                        break;
                    case "overlay": overlay.Begin();break;
                    case "copy": Clipboard.SetText(msg["text"]);break;
                    case "open":
                        var pick=new OpenFileDialog { Filter="图片或任务|*.jsonl;*.ndjson;*.flock;*.png;*.jpg;*.jpeg;*.webp;*.gif" };
                        if(pick.ShowDialog(this)==true)Open(pick.FileName);
                        break;
                    case "save":
                        var save=new SaveFileDialog { FileName="CursorFlock.jsonl",Filter="任务记录|*.jsonl" };
                        if(utf.GetByteCount(msg["text"])<=Limit && save.ShowDialog(this)==true)
                            File.WriteAllText(save.FileName,msg["text"],utf);
                        break;
                }
            } catch(Exception error) { Report(error.Message); }
        }

        /// 文件切换时清理未完成的 UTF-8 字符与半行事件。
        void Stop()
        {
            timer.Stop();input?.Dispose();input=null;tail="";decoder=utf.GetDecoder();
        }

        /// 报告读写错误并恢复可见窗口。
        void Report(string message)
        {
            Stop();overlay?.Return();Opacity=1;Send(new { action="fail",message });
        }

        /// 打开普通本地文件，图片直接传给离线渲染器。
        void Open(string path)
        {
            Stop();
            var file=new FileInfo(path);
            if(file.FullName.StartsWith(@"\\") || (file.Attributes & FileAttributes.ReparsePoint)!=0 || file.Length>Limit)
                throw new IOException("请选择 32 MB 内的本地普通文件");
            string ext=file.Extension.ToLowerInvariant().TrimStart('.');
            if(ext=="jpg")ext="jpeg";
            if(ext=="png"||ext=="jpeg"||ext=="gif"||ext=="webp"){
                Send(new {action="image",name=file.Name,data="data:image/"+ext+";base64,"+Convert.ToBase64String(File.ReadAllBytes(path))});
                return;
            }
            if(ext!="jsonl"&&ext!="ndjson"&&ext!="flock")throw new IOException("请选择图片或任务记录");
            input=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
            timer.Start();ReadMore(true);
        }

        /// 按新增字节读取，完整行才交给播放器。已结束的快照自动回放。
        void ReadMore(bool first)
        {
            try {
                long size=input.Length;
                if(size>Limit||size<input.Position)throw new IOException("任务过大或已截断");
                if(size==input.Position&&!first)return;
                var bytes=new byte[size-input.Position];
                int count=input.Read(bytes,0,bytes.Length);
                var chars=new char[utf.GetMaxCharCount(count)];
                tail+=new string(chars,0,decoder.GetChars(bytes,0,count,chars,0,false));
                int end=tail.LastIndexOf('\n')+1;
                if(end<tail.Length && Terminal(tail.Substring(end)))end=tail.Length;
                if(end==0&&!first)return;
                string text=tail.Substring(0,end);
                tail=tail.Substring(end);
                Send(new {action="receive",text,reset=first});
                string trimmed=text.TrimEnd();
                if(Terminal(trimmed.Substring(trimmed.LastIndexOf('\n')+1)))Stop();
            } catch(Exception error) { Report(error.Message); }
        }

        /// 半行、非 JSON 或非终态均不能结束跟随。
        bool Terminal(string line)
        {
            if(!line.TrimEnd().EndsWith("}"))return false;
            try {
                var record=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(line);
                return record.TryGetValue("type",out var kind) && (Equals(kind,"done")||Equals(kind,"error"));
            } catch(ArgumentException) { return false; }
              catch(InvalidOperationException) { return false; }
        }
    }
}
