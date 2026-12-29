/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const updates=require('../web/updates');
/** 模拟桌面宿主和提醒面板，不连接网络也不更改用户偏好。 */
function setup(cache={},normal=true){
  const nodes={},messages=[];
  /** 记录弹窗与点击行为，检查自动检查不会抢焦点。 */
  function get(id){
    return nodes[id]??={hidden:true,open:false,classList:{toggle(){}},showModal(){this.open=true;},close(){this.open=false;}};
  }
  const ui=updates.create(get,{mac:true,post:msg=>messages.push(msg)});
  ui.start({version:'0.5.0',cache:JSON.stringify(cache),normal});
  return {ui,nodes,messages,requests:()=>messages.filter(m=>m.action==='checkUpdate').length};
}
test('按数字比较三段稳定版本，拒绝预发布、超长、路径和脚本内容',()=>{
  for(const tag of ['v0.5.1','0.10.0','v1.0.0'])assert.equal(updates.newer(tag,'0.5.0'),true);
  for(const tag of ['v0.4.9','0.5.0','v0.5.0','v0.9.0-beta','v0.7.01','v202612288.0.1','v0.8.0/','<img>',null,{}])
    assert.equal(updates.newer(tag,'0.5.0'),false);
});
test('每日检查合并重复请求，仅更新角标，缓存新版在重启后仍可打开',()=>{
  const {ui,nodes,messages,requests}=setup();
  assert.equal(requests(),1);
  nodes.checkUpdate.onclick();
  assert.equal(requests(),1);
  ui.finish('v0.6.0');
  assert.equal(nodes.updatePanel.open,false);
  assert.equal(nodes.updateEntry.textContent,'新版 v0.6.0');
  const state=JSON.parse(messages.at(-1).value);
  assert.equal(updates.due(state,state.checked+86399999),false);
  assert.equal(updates.due(state,state.checked+86400000),true);
  assert.equal(updates.due(state,state.checked-1),true);
  const next=setup(state);
  next.nodes.updateEntry.onclick();
  assert.equal(next.requests(),0);
  assert.ok(next.nodes.updatePanel.open);
  assert.match(next.nodes.updateStatus.textContent,/v0.6.0/);
  next.nodes.updateClose.onclick();
  assert.equal(next.nodes.updatePanel.open,false);
});
test('关闭自动检查或启动演示时保持离线，手动检查可重试，失败不会误报最新版',()=>{
  for(const sample of [setup({auto:false}),setup({},false)]){
    const {ui,nodes,messages,requests}=sample;
    assert.equal(requests(),0);
    nodes.updateEntry.onclick();
    assert.equal(requests(),1);
    ui.finish('');
    assert.match(nodes.updateStatus.textContent,/暂时无法/);
    nodes.checkUpdate.onclick();
    ui.finish('v0.5.0');
    assert.equal(nodes.updateStatus.textContent,'当前已是最新版本');
    nodes.autoUpdate.checked=false;
    nodes.autoUpdate.onchange();
    assert.equal(JSON.parse(messages.at(-1).value).auto,false);
  }
});
test('桌面包、MCP 服务与 README 下载地址使用同一版本',()=>{
  /** 从源码目录读取构建元数据，独立于测试启动目录。 */
  function source(name){return fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');}
  const version=source('Windows/CursorFlock.csproj').match(/<Version>(.*?)<\/Version>/)[1];
  assert.ok(updates.parse(version));
  assert.ok(source('Resources/Info.plist').includes('CFBundleShortVersionString</key><string>'+version+'</string>'));
  assert.ok(source('Windows/app.manifest').includes('version="'+version+'.0"'));
  assert.ok(source('skills/cursorflock/scripts/bridge.py').includes('"version":"'+version+'"'));
  for(const name of ['windows-x64.zip','mac-arm64.zip','photoshop.mp4','illustrator.mp4','blender-30s.mp4','capcut-30s.mp4','web.zip','pptx-30s.mp4','figma-sample-30s.mp4','apartment-30s.mp4','cad-30s.mp4'])
    assert.ok(source('README.md').includes('/releases/download/v'+version+'/CursorFlock-'+version+'-'+name));
});

require('./generate')('稳定版按三段数值排序，关闭自动检查、时间回拨和日界均遵守缓存约定',int=>{
  const a=[int(10),int(999),int(999)],b=[...a];
  b[int(3)]=int(999);
  // 使用三位定长字符串作为与生产数值比较独立的参照。
  const key=v=>v.map(x=>String(x).padStart(3,'0')).join('');
  assert.equal(updates.newer('v'+a.join('.'),b.join('.')),key(a)>key(b));
  assert.equal(updates.newer(a.join('.')+'-beta',b.join('.')),false);
  const checked=1700000000000+int(1e9);
  for(const auto of [false,true])for(const age of [-1,0,86399999,86400000,int(3e8)-1e8])
    assert.equal(updates.due({auto,checked},checked+age),auto&&(age<0||age>=86400000));
});
