/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test');
/** 独立种子生成样本。失败时输出可直接重跑的种子，无需安装运行时依赖。 */
module.exports=function property(title,check,count=96){
  test(title,()=>{
    const base=Number(process.env.FLOCK_SEED??20261228)>>>0;
    for(let i=0;i<count;i++){
      let state=(base+i)>>>0;
      /** 生成可复现的半开区间随机整数。 */
      function int(max){
        state=(Math.imul(state,1664525)+1013904223)>>>0;
        return Math.floor(state/4294967296*max);
      }
      try{check(int,i);}
      catch(error){error.message+=' (FLOCK_SEED='+base+', 样本 '+i+')';throw error;}
    }
  });
};
