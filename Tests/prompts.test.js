/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const {readFileSync}=require('node:fs');
const test=require('node:test');
const assert=require('node:assert/strict');

/** 对照正式说明和播放器中可复制的文字，避免示例随版本偏离。 */
function read(path){
  return readFileSync(require('node:path').join(__dirname,'..',path),'utf8');
}
const html=read('web/index.html');
const prompts=[...html.matchAll(/<p class="promptText">([^<]+)<\/p>/g)].map(m=>m[1]);

test('九个场景都能直接发送，无需用户替换文件路径或参数',()=>{
  assert.equal(prompts.length,9);
  assert.match(prompts[8],/DXF.*30 秒/);
  for(const text of prompts){
    assert.match(text,/CursorFlock/);
    assert.doesNotMatch(text,/image_path|task_id|flock_|绝对路径|\{.*\}/);
    assert.ok(read('docs/AI接入.md').includes(text));
  }
  assert.match(prompts[0],/图层.*长图/);
  assert.match(prompts[1],/海报.*制作时不用展示.*成图.*Photoshop.*回放真实图层/);
  assert.match(prompts[2],/Illustrator.*不用实时跟随.*交付 .ai.*分层回放/);
  assert.match(prompts[3],/剪映.*CapCut.*可编辑草稿.*轨道.*回放/);
  assert.match(prompts[4],/Blender.*交付 .blend.*30 秒.*回放/);
  assert.match(prompts[6],/PowerPoint.*PPTX.*30 秒/);
  assert.match(prompts[7],/Figma.*插件.*清单/);
  assert.match(prompts[5],/Photoshop.*悬浮/);
});
test('项目首页和 Codex 默认提示词对应播放器的快捷入口',()=>{
  for(const text of prompts.slice(0,2))assert.ok(read('README.md').includes(text));
  assert.ok(read('skills/cursorflock/agents/openai.yaml').includes(prompts[0].replace('CursorFlock','$cursorflock')));
});
