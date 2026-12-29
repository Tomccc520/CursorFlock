/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
using System;
using System.IO;
using System.Net.Http;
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
        PhotoshopSession psSession;
        bool IllustratorLaunch=>Array.IndexOf(args,"--ai-live")>=0;
        bool TeamLaunch=>Array.IndexOf(args,"--precise")<0;
        bool LiveLaunch=>Array.IndexOf(args,"--ps-live")>=0||IllustratorLaunch;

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
            if(LiveLaunch||Array.IndexOf(args,"--overlay")>=0||Array.IndexOf(args,"--photoshop")>=0||Array.IndexOf(args,"--illustrator")>=0){Opacity=0;ShowActivated=false;}
            AllowDrop=true;
            PreviewDrop+=DropArtwork;
            Loaded += Initialize;
            timer.Tick += (s,e)=>ReadMore(false);
            Closed += (s,e)=>{ psSession=null;Stop(); overlay?.Dispose(); page.Dispose(); };
        }

        /// 拖入本地 PSD、AI 或时间轴文件时只使用系统提供的路径，其他格式仍交给网页播放器。
        void DropArtwork(object sender,DragEventArgs e){
            if(overlay==null||overlay.Active||!(e.Data.GetData(DataFormats.FileDrop) is string[] paths)||
               paths.Length==0||(!paths[0].EndsWith(".psd",StringComparison.OrdinalIgnoreCase)&&!paths[0].EndsWith(".ai",StringComparison.OrdinalIgnoreCase)&&!paths[0].EndsWith(".pptx",StringComparison.OrdinalIgnoreCase)&&!paths[0].EndsWith(".dxf",StringComparison.OrdinalIgnoreCase)&&!paths[0].EndsWith(".json",StringComparison.OrdinalIgnoreCase)))return;
            e.Handled=true;
            Send(new {action="endDrop"});
            try { Open(paths[0]); } catch(Exception error){ Report(error.Message); }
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
                overlay=new Overlay(this, page){OnFinish=()=>{
                    if(psSession?.Following==true)CancelWatch();
                    else psSession=null;
                }};
                // 将离线资源映射到专用虚拟域，避免中文路径和空格影响来源校验。
                core.SetVirtualHostNameToFolderMapping("cursorflock.invalid",Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"web"),
                    CoreWebView2HostResourceAccessKind.Deny);
                if(Array.IndexOf(args,"--player")>=0)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.flockPlayerOnly=true");
                if(!TeamLaunch)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.flockPrecise=true");
                else if(Array.IndexOf(args,"--collaboration")>=0)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.flockCollaboration=true");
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
            int index=Array.IndexOf(args,"--cursors"), count=0;
            if(index>=0 && index+1<args.Length)int.TryParse(args[index+1],out count);
            if(LiveLaunch){
                if(i<0||i+1>=args.Length||!args[i+1].EndsWith(".jsonl",StringComparison.OrdinalIgnoreCase)){Close();return;}
                Open(args[i+1]);
                if(input!=null)WatchPhotoshop(count==0?48:count,IllustratorLaunch,TeamLaunch);
                return;
            }
            if(Array.IndexOf(args,"--photoshop")>=0||Array.IndexOf(args,"--illustrator")>=0){
                StartPhotoshop(i>=0&&i+1<args.Length?args[i+1]:"",count==0?48:count,TeamLaunch,Array.IndexOf(args,"--illustrator")>=0);
                return;
            }
            if(i>=0 && i+1<args.Length) Open(args[i+1],count);
            else if(Array.IndexOf(args,"--long-demo")>=0) Send(new {action="demo"});
            else if(args.Length>0 && !args[0].StartsWith("--")) Open(args[0]);
            if(Array.IndexOf(args,"--overlay")>=0) overlay.Begin();
        }

        /// 结束只读会话，独立的 AI 跟随进程直接退出。
        void CancelWatch(){
            if(psSession?.Following!=true)return;
            psSession=null;
            if(LiveLaunch){Close();return;}
            Send(new {action="psWaiting",active=false});
        }

        /// 每次只允许一个 COM 查询，绑定首个文档，失焦时暂停，切换文档时清空动画。
        async void WatchPhotoshop(int count,bool illustrator,bool team){
            if(psSession!=null||overlay.Active)return;
            var session=psSession=new PhotoshopSession("",count,true,illustrator,team);
            if(illustrator){
                overlay.Illustrator=overlay.Following=true;
                Send(new {action="psObserve",label="",region="",count=session.Count});
                overlay.Begin();
            }
            var deadline=DateTime.UtcNow.AddSeconds(90);
            if(!LiveLaunch)Send(new {action="psWaiting",active=true});
            try {
                while(psSession==session){
                    if(!overlay.Active&&DateTime.UtcNow>deadline)throw new InvalidOperationException("未找到前台 PS 文档，跟随已取消");
                    if(overlay.AdobeFront()){
                        await session.Advance();
                        if(psSession!=session)return;
                        if(overlay.AdobeFront()){
                            if(illustrator){
                                Send(new {action="psObserve",illustrator=session.Illustrator,label=session.Label,region=session.Region,count=session.Count});
                            }else if(session.Bounds.HasValue){
                                overlay.AlignPhotoshop(session.Bounds.Value);
                                Send(new {action="psObserve",illustrator=session.Illustrator,label=session.Label,region=session.Region,count=session.Count});
                                if(!overlay.Active){
                                    overlay.Photoshop=overlay.Following=true;
                                    overlay.Begin();
                                }
                            }else if(overlay.Active)Send(new {action="psObserve",label="",region="",count=session.Count});
                        }
                    }
                    await System.Threading.Tasks.Task.Delay(550);
                }
            }catch(Exception e){
                if(psSession!=session)return;
                if(LiveLaunch){Close();return;}
                overlay.Return();CancelWatch();Send(new {action="fail",message=e.Message});
            }
        }

        /// 只使用当前文档或命令行显式给出的源文件，演示文档由目标软件新建。
        void StartPhotoshop(string path,int count,bool team,bool illustrator=false)
        {
            if(psSession!=null)return;
            psSession=new PhotoshopSession(path,count,illustrator:illustrator,team:team||illustrator);
            AdvancePhotoshop(true);
        }

        /// 失焦时暂停复制。退出后丢弃旧会话回调，禁止操作新的文档。
        async void AdvancePhotoshop(bool first=false)
        {
            var session=psSession;
            if(session==null||session.Following||session.Busy||session.Done)return;
            session.Busy=true;
            try {
                while(!first&&!(session.Illustrator?overlay.AdobeFront():overlay.CanAdvance)){
                    await System.Threading.Tasks.Task.Delay(250);
                    if(session!=psSession)return;
                }
                await session.Advance();
                if(session!=psSession)return;
                Send(new {action="psFrame",illustrator=session.Illustrator,preview=session.Preview,label=session.Label,region=session.Region,count=session.Count});
                if(first){overlay.Photoshop=!session.Illustrator;overlay.Illustrator=session.Illustrator;}
                if(!session.Done&&session.Bounds.HasValue)overlay.AlignPhotoshop(session.Bounds.Value);
                if(first)overlay.Begin();
            } catch(Exception e){
                if(session!=psSession)return;
                psSession=null;overlay.Return();Opacity=1;Show();Activate();
                Send(new {action="fail",message=e.Message});
            } finally {session.Busy=false;}
        }

        /// 只请求本项目的公开正式版标签，禁用 Cookie、重定向及系统凭据。
        async void CheckUpdate()
        {
            string tag="";
            try {
                using(var client=new HttpClient(new HttpClientHandler {UseCookies=false,AllowAutoRedirect=false,UseDefaultCredentials=false})){
                    client.Timeout=TimeSpan.FromSeconds(10);
                    client.MaxResponseContentBufferSize=262144;
                    client.DefaultRequestHeaders.UserAgent.ParseAdd("CursorFlock");
                    var text=await client.GetStringAsync("https://api.github.com/repos/Tomccc520/CursorFlock/releases/latest");
                    var release=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(text);
                    if(Equals(release["draft"],false)&&Equals(release["prerelease"],false)&&
                       release["tag_name"] is string value&&value.Length<=32)tag=value;
                }
            } catch(Exception) {
                // 离线、限流或返回内容格式不符时，由更新面板提供手动重试。
            }
            if(IsLoaded&&!Dispatcher.HasShutdownStarted)Send(new {action="updateResult",tag});
        }

        /// 只把内置站点交给系统浏览器，打开失败时继续播放当前任务。
        void OpenProjectLink(string id)
        {
            string address;
            switch(id) {
                case "releases": address="https://github.com/Tomccc520/CursorFlock/releases/latest";break;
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
                    case "ready":
                        Send(new {action="updateStart",version=typeof(Player).Assembly.GetName().Version.ToString(3),normal=args.Length==0});
                        Start();break;
                    case "checkUpdate": CheckUpdate();break;
                    case "stop": Stop();break;
                    case "projectLink":
                        if(msg.TryGetValue("id",out var id)) OpenProjectLink(id);
                        break;
                    case "aiWatch":
                    case "psWatch":
                        int.TryParse(msg["count"],out int pointers);
                        WatchPhotoshop(pointers,msg["action"]=="aiWatch",msg.TryGetValue("team",out var watchTeam)&&watchTeam=="1");break;
                    case "psCancel": CancelWatch();break;
                    case "aiStart":
                        int.TryParse(msg["count"],out int aiCount);
                        StartPhotoshop("",aiCount,true,true);break;
                    case "psStart":
                        int.TryParse(msg["count"],out int requested);
                        StartPhotoshop("",requested,msg.TryGetValue("team",out var replayTeam)&&replayTeam=="1");break;
                    case "psNext":
                        if(psSession!=null&&!psSession.Busy){
                            psSession.PlaybackMode=msg.TryGetValue("mode",out var playback)?playback:"";
                            AdvancePhotoshop();
                        }
                        break;
                    case "restorePlayer": overlay.Return();break;
                    case "quitPlayer": Close();break;
                    case "cutOverlay":
                        if(psSession!=null||overlay.Active){Send(new {action="restore"});break;}
                        overlay.VideoEditor=true;overlay.Begin();break;
                    case "overlay": overlay.Begin();break;
                    case "copy": Clipboard.SetText(msg["text"]);break;
                    case "open":
                        var pick=new OpenFileDialog { Filter="图片或任务|*.jsonl;*.ndjson;*.flock;*.png;*.jpg;*.jpeg;*.webp;*.gif;*.psd;*.ai;*.json;*.dxf;*.pptx" };
                        int.TryParse(msg.TryGetValue("count",out var requestedCount)?requestedCount:"0",out int selectedCount);
                        if(pick.ShowDialog(this)==true)Open(pick.FileName,selectedCount);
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
            if(LiveLaunch){Close();return;}
            Stop();overlay?.Return();Opacity=1;Send(new { action="fail",message });
        }

        /// 打开普通本地文件，图片直接传给离线渲染器。
        void Open(string path,int count=0)
        {
            Stop();
            var file=new FileInfo(path);
            if(file.FullName.StartsWith(@"\\") || (file.Attributes & FileAttributes.ReparsePoint)!=0 || file.Length>Limit)
                throw new IOException("请选择 32 MB 内的本地普通文件");
            string ext=file.Extension.ToLowerInvariant().TrimStart('.');
            // CAD 文本仅传给离线页面，保持原图纸不变。
            if(ext=="dxf"){
                if(file.Length>8*1024*1024)throw new IOException("DXF 图纸不能超过 8 MB");
                Send(new {action="dxf",name=file.Name,text=File.ReadAllText(file.FullName,Encoding.UTF8),count});
                return;
            }
            // 在剪辑草稿之前区分 Figma 插件清单，避免混用两个 JSON 协议。
            if(ext=="pptx"||file.Name.EndsWith(".flockfig.json",StringComparison.OrdinalIgnoreCase)){
                var payload=ext=="pptx"?Convert.ToBase64String(File.ReadAllBytes(file.FullName)):File.ReadAllText(file.FullName,Encoding.UTF8);
                Send(new {action="design",name=file.Name,text=payload,count});
                return;
            }
            if(ext=="json"){
                if(file.Length>16*1024*1024)throw new IOException("时间轴文件不能超过 16 MB");
                Send(new {action="cut",name=file.Name,text=File.ReadAllText(file.FullName,Encoding.UTF8),count});
                return;
            }
            if(ext=="ai"){StartPhotoshop(file.FullName,count>0?count:48,true,true);return;}
            if(ext=="psd"&&Array.IndexOf(args,"--player")<0&&Array.IndexOf(args,"--overlay")<0){
                StartPhotoshop(file.FullName,count>0?count:48,true);
                return;
            }
            if(ext=="jpg")ext="jpeg";
            if(ext=="png"||ext=="jpeg"||ext=="gif"||ext=="webp"||ext=="psd"){
                if(ext=="psd")ext="vnd.adobe.photoshop";
                Send(new {action="image",count,name=file.Name,data="data:image/"+ext+";base64,"+Convert.ToBase64String(File.ReadAllBytes(path))});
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
                if(!LiveLaunch)Send(new {action="receive",text,reset=first});
                string trimmed=text.TrimEnd();
                var lastLine=trimmed.Substring(trimmed.LastIndexOf('\n')+1);
                if(Terminal(lastLine)){
                    Stop();
                    if(LiveLaunch){
                        psSession=null;
                        if(TeamLaunch&&overlay.Active&&Terminal(lastLine,true))FinishCrew();
                        else Close();
                    }
                }
            } catch(Exception error) { Report(error.Message); }
        }

        /// 让最后一组指针异步退出，避免关闭时阻塞界面线程。
        async void FinishCrew(){
            Send(new {action="finishCrew"});
            await System.Threading.Tasks.Task.Delay(860);
            if(IsLoaded)Close();
        }

        /// 半行、非 JSON 或非终态均不能结束跟随。
        bool Terminal(string line,bool successOnly=false)
        {
            if(!line.TrimEnd().EndsWith("}"))return false;
            try {
                var record=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(line);
                return record.TryGetValue("type",out var kind) && (Equals(kind,"done")||!successOnly&&Equals(kind,"error"));
            } catch(ArgumentException) { return false; }
              catch(InvalidOperationException) { return false; }
        }
    }
}
