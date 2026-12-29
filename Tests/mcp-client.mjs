/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, stat, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const timeline=createRequire(import.meta.url)(resolve('web/timeline.js'));
const python=process.platform==='win32'?'python':'python3';
const input=resolve('skills/cursorflock/scripts/bridge.py');
const workspace=await mkdtemp(resolve('.build/test-mcp-'));
const env={...process.env,CURSORFLOCK_TASK_DIR:workspace,CURSORFLOCK_NO_OPEN:'1'};
/** 使用独立子进程模拟客户端在不同会话中重连。 */
async function connect(){
  const client=new Client({name:'cursorflock-integration',version:'1.0'});
  await client.connect(new StdioClientTransport({command:python,args:[input,'--stdio'],env}));
  return client;
}
/** 只将经过标准 SDK 校验的调用结果交给断言。 */
async function invoke(client,name,args,fail=false){
  const r=await client.callTool({name,arguments:args});
  assert.equal(Boolean(r.isError),fail,r.content[0].text);
  if(!fail)return JSON.parse(r.content[0].text);
}
const a=await connect(), b=await connect();
try {
  assert.deepEqual((await a.listTools()).tools.map(x=>x.name),['flock_start','flock_update','flock_finish','flock_status','flock_open','flock_rebuild','flock_design','flock_cad','flock_blender','flock_cut']);
  await a.ping();
  for(const [file,effect] of [['sunclub.pptx','pptx_objects'],['pace.flockfig.json','figma_layers']]){
    const doc=await invoke(a,'flock_design',{design_path:resolve('examples',file),open_player:false});
    assert.deepEqual([doc.effect,doc.duration,doc.cursor_count,doc.player],[effect,30,34,'not_opened']);
  }
  const broken=resolve(workspace,'bad.pptx');
  await writeFile(broken,'not a package');
  for(const path of [broken,resolve('examples/editor.flockcut.json'),'example.fig'])
    await invoke(a,'flock_design',{design_path:path},true);
  const cad=await invoke(a,'flock_cad',{dxf_path:resolve('examples/camera.dxf')});
  assert.deepEqual([cad.effect,cad.duration,cad.player],['cad_layers',30,'not_opened']);
  await invoke(a,'flock_cad',{dxf_path:resolve('drawing.dwg')},true);
  const blend_path=resolve(workspace,'sample.blend');
  await writeFile(blend_path,'BLENDER-v410');
  const scene=await invoke(a,'flock_blender',{blend_path});
  assert.deepEqual([scene.duration,scene.cursor_count,scene.player],[30,34,'not_opened']);
  await invoke(a,'flock_blender',{blend_path,duration:17},true);
  const cut=await invoke(a,'flock_cut',{draft_path:resolve('examples/editor.flockcut.json')});
  assert.deepEqual([cut.tracks,cut.clips,cut.end_us,cut.player],[5,21,24000000,'not_opened']);
  assert.equal(cut.record,undefined);
  await invoke(a,'flock_cut',{draft_path:resolve('README.md')},true);
  const image_path=resolve('examples/orange.jpg');
  const show=await invoke(a,'flock_rebuild',{image_path,cursor_count:64});
  assert.equal(show.player,'record_only');
  const single=timeline.read(await readFile(show.record,'utf8'));
  assert.equal(single.frames.at(-1).cursorCount,64);
  assert.ok(single.frames.at(-1).presentation);
  assert.equal(timeline.reelFor(single,'real').duration,12000);
  assert.equal((await invoke(b,'flock_status',{task_id:show.task_id})).state,'done');
  const layered=await invoke(a,'flock_rebuild',{image_path,effect:'layers',cursor_count:40,overlay:true});
  assert.equal(layered.player,'record_only');
  await invoke(a,'flock_rebuild',{image_path,overlay:'true'},true);
  const layers=timeline.read(await readFile(layered.record,'utf8'));
  assert.equal(layers.frames[1].effect,'layers');
  assert.ok(layers.frames[1].presentation);
  await invoke(a,'flock_rebuild',{image_path,effect:'track'},true);
  await invoke(a,'flock_rebuild',{image_path,cursor_count:65},true);
  await invoke(a,'flock_rebuild',{image_path:resolve('README.md')},true);
  // 真实 PSD 路径不产生含隐藏图层的记录，实时预览按层名强制走跟随模式。
  const vector=resolve(workspace,'海报.ai');
  await writeFile(vector,'%PDF-1.6');
  const ai=await invoke(a,'flock_rebuild',{image_path:vector});
  assert.equal(ai.effect,'illustrator');
  assert.equal(ai.player,'not_opened');
  assert.equal(ai.validation,'header_only');
  assert.equal(ai.requires_calibration,true);
  assert.equal(ai.record,undefined);
  await invoke(a,'flock_rebuild',{image_path:vector,photoshop:true},true);
  const psd=await invoke(a,'flock_rebuild',{image_path:resolve('Tests/fixtures/test.psd'),cursor_count:40});
  assert.equal(psd.effect,'photoshop');
  assert.equal(psd.cursor_count,40);
  const local=await invoke(a,'flock_rebuild',{image_path:psd.source,photoshop:false});
  assert.equal(local.effect,'psd_layers');
  const precise=await invoke(a,'flock_rebuild',{image_path:psd.source,collaboration:false});
  assert.equal(precise.cursor_count,4);
  await invoke(a,'flock_rebuild',{image_path:psd.source,photoshop:true,overlay:true},true);
  assert.equal(psd.player,'not_opened');
  assert.ok(!psd.record&&!psd.task_id);
  const linked=await invoke(a,'flock_rebuild',{image_path:psd.source,photoshop:true});
  assert.equal(linked.effect,'photoshop');
  assert.equal(linked.cursor_count,48);
  assert.equal(linked.player,'not_opened');
  await invoke(a,'flock_rebuild',{image_path,photoshop:true},true);
  // 只读跟随不需要图片或坐标。无桌面窗口时不误报 PS 已连接。
  const watch={title:'只读 PS 跟随',steps:['制作'],photoshop_live:true};
  for(const conflict of [{overlay:true},{effect:'layers'},{open_player:false}]){
    await invoke(a,'flock_start',{...watch,...conflict},true);
  }
  await invoke(a,'flock_start',{...watch,illustrator_live:true},true);
  // 设计软件只允许绑定一个，只读协作展示保留模式和数量供客户端检查。
  for(const key of ['illustrator_live','photoshop_live']){
    const team=await invoke(a,'flock_start',{title:'协作展示',steps:['排版'],[key]:true});
    assert.equal(team[key],true);
    assert.equal(team.player,'record_only');
    await invoke(a,'flock_finish',{task_id:team.task_id,outcome:'done',message:'完成'});
    const frames=timeline.read(await readFile(team.record,'utf8')).frames;
    assert.ok(frames.every(f=>f.collaboration&&f.cursorCount===48));
  }
  const live=await invoke(a,'flock_start',watch);
  assert.equal(live.player,'record_only');
  assert.equal(live.photoshop_live,true);
  await invoke(b,'flock_update',{task_id:live.task_id,step:0,message:'商品图层'});
  await invoke(a,'flock_finish',{task_id:live.task_id,outcome:'done',message:'完成'});
  const phases=timeline.read(await readFile(live.record,'utf8')).frames;
  assert.deepEqual(phases.map(x=>x.type),['start','progress','done']);
  assert.ok(phases.every(x=>!x.preview&&x.effect==='track'));
  const project=await invoke(a,'flock_start',{title:'分层海报',steps:['排版'],effect:'rebuild'});
  const layer={task_id:project.task_id,step:0,message:'已放入商品',layer_name:'商品'};
  await invoke(a,'flock_update',layer,true);
  await invoke(a,'flock_update',{...layer,image_path});
  await invoke(a,'flock_finish',{task_id:project.task_id,outcome:'done',message:'已验证'});
  const record=timeline.read(await readFile(project.record,'utf8'));
  assert.equal(record.frames[1].layerName,'商品');
  assert.equal(record.frames.at(-1).effect,'track');
  assert.equal(timeline.canBuild(record.frames.at(-1)),false);
  const work=await invoke(a,'flock_start',{title:'新预览',overlay:true,steps:['绘制'],effect:'rebuild',cursor_count:40});
  const params={task_id:work.task_id,step:0,message:'排版'};
  const agents=Array.from({length:64},(_,i)=>({id:String(i),x:i/64,y:.5,label:'块'+i}));
  await invoke(b,'flock_update',{...params,agents,cursor_count:64,focus_y:.64});
  await invoke(b,'flock_update',{...params,focus_y:1.2},true);
  await invoke(b,'flock_update',{...params,agents:[...agents,agents[0]]},true);
  await invoke(a,'flock_finish',{task_id:work.task_id,outcome:'done',message:'完成',image_path});
  const latest=timeline.read(await readFile(work.record,'utf8'));
  assert.equal(latest.frames[1].agents.length,64);
  assert.equal(latest.frames[1].focusY,.64);assert.equal(latest.frames[2].focusY,undefined);
  assert.equal(latest.frames[2].cursorCount,64);
  assert.ok(timeline.canBuild(latest.frames[2]));
  const left=await invoke(a,'flock_start',{title:'海报',steps:['分析','定位','复核'],image_path:resolve('examples/orange.jpg')});
  const right=await invoke(b,'flock_start',{title:'另一任务',steps:['创建','输出']});
  assert.notEqual(left.task_id,right.task_id);
  assert.equal(left.player,'record_only');
  if(process.platform!=='win32')assert.equal((await stat(left.record)).mode&0o777,0o600);
  const id={task_id:left.task_id};
  const point={id:'title',label:'标题',x:.2,y:.15,box:[.05,.08,.9,.19]};
  await invoke(a,'flock_update',{...id,step:1,message:'定位',agents:[point],highlight:true});
  const calls=Array.from({length:30},(_,i)=>invoke(i%2?a:b,'flock_update',{...id,step:1,message:'区域 '+i}));
  await Promise.all(calls);
  await a.close();
  const recovered=await invoke(b,'flock_status',id);
  assert.equal(recovered.events,32);assert.equal(recovered.progress,null);
  assert.equal((await invoke(b,'flock_open',{...id,overlay:true})).player,'record_only');
  await invoke(b,'flock_update',{...id,step:2,message:'复核结果',progress:92});
  for(const change of [{step:0},{progress:1},{agents:[{...point,x:5}]},{agents:[{...point,box:[.2,.2,.9,.9]}]},
    {agents:[point,point]},{image_path:resolve('README.md')},{task_id:'../a'},{other:1}])
    await invoke(b,'flock_update',{...id,step:2,message:'无效',...change},true);
  await invoke(b,'flock_finish',{task_id:right.task_id,outcome:'error',message:'主动停止'});
  const report=JSON.parse(execFileSync(python,[input,'flock_finish',JSON.stringify({...id,outcome:'done',message:'完成'})],{env,encoding:'utf8'}));
  assert.equal(report.events,34);
  await invoke(b,'flock_finish',{...id,outcome:'done',message:'重复'},true);
  const l=timeline.read(await readFile(left.record,'utf8')),r=timeline.read(await readFile(right.record,'utf8'));
  assert.equal(l.frames.length,34);assert.equal(l.frames.at(-1).type,'done');
  assert.equal(l.frames.at(-1).agents[0].label,'标题');
  assert.ok(l.frames.at(-1).image.startsWith('data:image/jpeg'));
  assert.equal(r.frames.length,2);assert.equal(r.frames.at(-1).type,'error');
  console.log('PASS',workspace,'双客户端、并发追加、断线、CLI 接力、实际播放器解析、错误状态与数据边界');
} finally {await a.close();await b.close();}
