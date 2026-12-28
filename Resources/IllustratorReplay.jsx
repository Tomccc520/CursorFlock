/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
/** 只有明确的回放入口调用本脚本。每个可见对象复制一次，后续只在本次新建的文档中显示。 */
(function(path,token){
    var limit=512, target, source, jobs=[], order=[], nonce, done=0, batch=0, mark, i, view;
    /** 指定文件优先复用已打开的文档。空路径表示当前 Illustrator 画板。 */
    function original(){
        if(!path){
            if(!app.documents.length)throw Error("请打开 Illustrator 文档或导入 .ai 文件");
            return app.activeDocument;
        }
        var file=new File(path);
        if(!/\.ai$/i.test(path)||!file.exists)throw Error("请选择本机 .ai 源文件");
        for(var n=0;n<app.documents.length;n++){
            var doc=app.documents[n];
            try{if(doc.fullName.fsName===file.fsName)return doc;}catch(_){}
        }
        return app.open(file);
    }
    /** 复制可见的直属对象。编组、剪切组和复合路径作为完整素材，避免拆散蒙版。 */
    function collect(parent,board){
        var n,layer,item,b;
        for(n=parent.layers.length-1;n>=0;n--){
            layer=parent.layers[n];
            if(!layer.visible)continue;
            var list=layer.pageItems;
            for(var j=list.length-1;j>=0;j--){
                item=list[j];
                if(item.parent.typename!=="Layer"||item.hidden||item.guides)continue;
                b=item.visibleBounds;
                if(b[2]<=board[0]||b[0]>=board[2]||b[1]<=board[3]||b[3]>=board[1])continue;
                if(jobs.length>=limit)throw Error("当前画板超过 512 个对象，请先编组后再回放");
                var text=item.typename==="TextFrame",name=item.name||layer.name||"图形";
                if(text&&!/文字|标题|文案/.test(name))name="文字 "+name;
                jobs.push({item:item,box:b,label:name,layer:layer,base:b[0]<=board[0]+1&&b[1]>=board[1]-1&&b[2]>=board[2]-1&&b[3]<=board[3]+1});
            }
            if(layer.layers.length)collect(layer,board);
        }
    }
    /** 新建同尺寸画板，原稿的锁定、选择、可见性和文件内容均不写入。 */
    function prepare(){
        source=original();
        var board=source.artboards[source.artboards.getActiveArtboardIndex()].artboardRect;
        collect(source,board);
        if(!jobs.length)throw Error("当前画板没有可回放的可见对象");
        nonce=String(new Date().getTime())+String(Math.floor(Math.random()*10000));
        mark="CursorFlock "+nonce;
        target=app.documents.add(source.documentColorSpace,board[2]-board[0],board[1]-board[3]);
        var empty=target.layers[0],dest=target.artboards[0].artboardRect;
        empty.name=mark;
        for(var n=0;n<jobs.length;n++){
            var job=jobs[n],layer=target.layers.add();
            layer.name=job.label;
            var copy=job.item.duplicate(layer,ElementPlacement.PLACEATBEGINNING);
            copy.locked=false;
            var rect=copy.visibleBounds;
            var dx=job.box[0]-board[0]+dest[0]-rect[0],dy=job.box[1]-board[1]+dest[1]-rect[1];
            if(Math.abs(dx)>.01||Math.abs(dy)>.01)copy.translate(dx,dy);
            layer.opacity=job.layer.opacity;
            layer.blendingMode=job.layer.blendingMode;
            layer.visible=false;
            order.push(n);
        }
        // 显示次序独立于图层栈。背景优先，同一行从左到右，原有遮挡关系不变。
        order.sort(function(a,b){
            var u=jobs[a],v=jobs[b];
            if(u.base!==v.base)return u.base?-1:1;
            if(u.base)return a-b;
            return Math.round(v.box[1]/12)-Math.round(u.box[1]/12)||u.box[0]-v.box[0]||a-b;
        });
        target.activeLayer=empty;
        target.selection=null;
        app.redraw();
    }
    /** 通过副本专属的空图层和对象数量校验身份，拒绝切换文档、重复提交及结构变化。 */
    function resume(){
        if(!/^\d+(,\d+){3,514}$/.test(token)||!app.documents.length)throw Error("Illustrator 回放会话已失效");
        var fields=token.split(",");
        nonce=fields.shift();done=Number(fields.shift());batch=Number(fields.shift());
        mark="CursorFlock "+nonce;
        target=app.activeDocument;
        var count=fields.length;
        if(target.layers.length!==count+1||target.layers[count].name!==mark||target.layers[count].pageItems.length||
            target.layers[count].layers.length||batch<1||batch>3||done+batch>count)
            throw Error("演示文档或图层结构已变化，回放已停止");
        var used={};
        for(var n=0;n<count;n++){
            var index=Number(fields[n]);
            if(index>=count||used[index])throw Error("回放顺序无效");
            used[index]=true;order.push(index);
        }
        for(n=0;n<batch;n++){
            var layer=at(done+n);
            if(layer.visible||layer.pageItems.length!==1||layer.layers.length)throw Error("演示图层已变化，回放已停止");
        }
        for(n=0;n<batch;n++)at(done++).visible=true;
        if(done===count){
            target.activeLayer=at(count-1);
            target.layers[count].remove();
        }
        app.redraw();
    }
    /** 图层从底向上创建，索引按原始堆叠顺序反查。 */
    function at(rank){return target.layers[order.length-1-order[rank]];}
    /** 由 Illustrator 的视口与素材边界直接投影到完整绘图区，画板外不虚构落点。 */
    function region(layer){
        var b=layer.pageItems[0].visibleBounds,w=view[2]-view[0],h=view[1]-view[3];
        var x=Math.max(0,(b[0]-view[0])/w),y=Math.max(0,(view[1]-b[1])/h);
        var r=Math.min(1,(b[2]-view[0])/w),s=Math.min(1,(view[1]-b[3])/h);
        if(r<x||s<y||x>=1||y>=1)return "offscreen";
        return [x,y,Math.min(1-x,Math.max(.001,r-x)),Math.min(1-y,Math.max(.001,s-y))].join(",");
    }
    try{
        if(token)resume();else prepare();
        if(done===order.length)return "done";
        var active=target.activeView||target.views[0];
        if(Math.abs(active.rotateAngle||0)>.001)throw Error("请恢复水平视图后重新回放");
        view=active.bounds;
        if(!(view[2]>view[0]&&view[1]>view[3]))throw Error("无法定位 Illustrator 绘图区");
        var first=at(done),area=region(first),row=first.pageItems[0].visibleBounds[1];
        batch=1;
        while(batch<3&&done+batch<order.length&&Math.abs(at(done+batch).pageItems[0].visibleBounds[1]-row)<12)batch++;
        var record=[area,done+","+batch];
        for(i=done+1;i<Math.min(done+8,order.length);i++){
            var next=at(i);
            record.push(encodeURIComponent(next.name)+":"+region(next));
        }
        return [nonce,done,batch].concat(order).join(",")+"|"+encodeURIComponent(first.name)+"|"+record.join(";")+"|";
    }catch(error){
        // 仅初始化失败时关闭本脚本刚创建的未保存副本，不触碰源文件或用户当前文档。
        if(!token&&target&&target!==source)try{target.close(SaveOptions.DONOTSAVECHANGES);}catch(_){}
        return "error|Illustrator 回放失败，"+error.message;
    }
})(arguments[0],arguments[1])
