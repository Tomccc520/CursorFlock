/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 桌面更新提醒只处理版本号。下载入口由宿主固定，网络响应不能指定链接。 */
const ReleaseNotice=(()=>{
  const day=86400000;
  /** 仅接受稳定版三段数字，逐段比较以区分 0.10 和 0.9。 */
  function parse(value){
    if(typeof value!=='string'||!/^v?(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.test(value))return null;
    return value.replace(/^v/,'').split('.').map(Number);
  }
  /** 本地测试包版本更高时不提示降级。 */
  function newer(tag,current){
    const a=parse(tag),b=parse(current);
    if(!a||!b)return false;
    const i=a.findIndex((n,j)=>n!==b[j]);
    return i>=0&&a[i]>b[i];
  }
  /** 仅普通启动允许自动检查。系统时间回拨或缓存损坏时重新检查。 */
  function due(state,now){
    const age=now-state.checked;
    return state.auto!==false&&(!Number.isSafeInteger(state.checked)||age<0||age>=day);
  }
  /** 复用两端的轻量提醒，自动请求只更新角标，不抢焦点。 */
  function create(get,host){
    const entry=get('updateEntry'),panel=get('updatePanel'),toggle=get('autoUpdate'),check=get('checkUpdate');
    let current,state,busy=false,failed=false;
    /** macOS 使用非持久网页，更新偏好单独交给宿主；Windows 使用应用专属存储。 */
    function save(){
      const value=JSON.stringify(state);
      if(host.mac)host.post({action:'updatePrefs',value});
      else try{localStorage.setItem('cursorflock.updates',value);}catch{}
    }
    /** 新版入口在离线时继续显示上一次确认的版本。 */
    function render(){
      const available=newer(state.latest,current);
      entry.textContent=available?'新版 '+state.latest:'检查更新';
      entry.classList.toggle('available',available);
      get('updateVersion').textContent='当前版本 v'+current;
      get('updateStatus').textContent=busy?'正在查询 GitHub…':failed?'暂时无法检查更新，请稍后重试。':
        available?'可更新到 '+state.latest:state.latest?'当前已是最新版本':'尚未检查更新';
      get('updateDownload').textContent=available?'查看并下载新版':'查看发布页';
      check.disabled=busy;
      toggle.checked=state.auto;
    }
    /** 合并重复点击，自动检查失败后也遵守检查间隔。 */
    function request(){
      if(busy)return;
      busy=true;state.checked=Date.now();save();render();
      host.post({action:'checkUpdate'});
    }
    /** 只接收宿主提取出的稳定版标签，不解析发布页中的 HTML。 */
    function finish(tag){
      if(!busy)return;
      busy=false;failed=!parse(tag);
      if(!failed)state.latest='v'+parse(tag).join('.');
      save();render();
    }
    /** 在宿主确认普通桌面启动后读取本地偏好，命令行演示只提供手动入口。 */
    function start({version,normal,cache}){
      if(state||!parse(version))return;
      current=version;
      let saved;
      try{saved=JSON.parse(host.mac?cache:localStorage.getItem('cursorflock.updates'));}catch{}
      state={auto:saved?.auto!==false,checked:saved?.checked,latest:parse(saved?.latest)?saved.latest:''};
      entry.hidden=false;
      entry.onclick=()=>{panel.showModal();if(!newer(state.latest,current))request();};
      check.onclick=request;
      get('updateClose').onclick=()=>panel.close();
      toggle.onchange=()=>{state.auto=toggle.checked;save();};
      render();
      if(normal&&due(state,Date.now()))request();
    }
    return {start,finish};
  }
  return {parse,newer,due,create};
})();
if(typeof module!=='undefined')module.exports=ReleaseNotice;
