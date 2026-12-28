/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
/** 协作回放在副本中分批显示图层，精准回放逐层复制。宿主保存文档和图层 ID，网页只能请求继续。 */
(function (path, token, displayMode) {
    /** 从底到顶找出下一个可见顶层对象，保留组内的蒙版与层级。 */
    function nextIndex(doc, index) {
        while (index >= 0 && !doc.layers[index].visible) index--;
        return index;
    }
    /** 以原稿像素作为坐标系。无独立范围的调整层使用全画布。 */
    function region(layer, doc, strict) {
        var w = doc.width.as("px"), h = doc.height.as("px"), b = layer.bounds;
        var x = Math.max(0, b[0].as("px") / w), y = Math.max(0, b[1].as("px") / h);
        var r = Math.min(1, b[2].as("px") / w), d = Math.min(1, b[3].as("px") / h);
        if (r > x && d > y) return [x, y, r-x, d-y];
        return strict ? null : [0,0,1,1];
    }
    /** 读取当前演示文档的视图描述，不访问屏幕像素或系统鼠标。 */
    function viewProperty(name) {
        if (views[name]) return views[name];
        var ref = new ActionReference(), id = stringIDToTypeID;
        ref.putProperty(id("property"), id(name));
        ref.putEnumerated(id("document"), id("ordinal"), id("targetEnum"));
        return views[name] = executeActionGet(ref);
    }
    /** 反算 PS 视口到文档的变换，再裁切到可见画布。失败时仅允许用户主动校准。 */
    function project(box, doc) {
        var fallback = box.join(",") + "|";
        try {
            var id = stringIDToTypeID;
            var info = viewProperty("viewInfo").getObjectValue(id("viewInfo"));
            var b = info.getObjectValue(id("activeView")).getObjectValue(id("globalBounds"));
            var t = viewProperty("viewTransform").getList(id("viewTransform"));
            if (t.count !== 6 || Math.abs(t.getDouble(1)) > 0.00001 || Math.abs(t.getDouble(2)) > 0.00001)
                throw Error("请将 PS 画布旋转角度恢复为零");
            var sx = t.getDouble(0), sy = t.getDouble(3);
            if (!(sx > 0 && sy > 0)) return fallback;
            /** PS 版本不同，视口边界可能是整数、浮点或带单位的数值。 */
            function edge(name) {
                var k = id(name), type = b.getType(k);
                if (type === DescValueType.INTEGERTYPE) return b.getInteger(k);
                if (type === DescValueType.DOUBLETYPE) return b.getDouble(k);
                return b.getUnitDoubleValue(k);
            }
            var x = edge("left") - t.getDouble(4)/sx, y = edge("top") - t.getDouble(5)/sy;
            var w = doc.width.as("px")/sx, h = doc.height.as("px")/sy;
            var l = Math.round(Math.max(edge("left"), x)), top = Math.round(Math.max(edge("top"), y));
            var r = Math.round(Math.min(edge("right"), x+w)), bottom = Math.round(Math.min(edge("bottom"), y+h));
            if (!(r-l >= 32 && bottom-top >= 32)) return fallback;
            // 协作模式允许小指针经过画布外的灰色工作区，边界仍限制在 PS 视口内。
            if (displayMode === "team"||displayMode==="prepare"||displayMode==="player") {
                l = Math.round(edge("left")); top = Math.round(edge("top"));
                r = Math.round(edge("right")); bottom = Math.round(edge("bottom"));
            }
            views.key = [x,y,w,h,l,top,r,bottom].join(",");
            var a = Math.max(l, x+box[0]*w), c = Math.max(top, y+box[1]*h);
            var endX = Math.min(r, x+(box[0]+box[2])*w), endY = Math.min(bottom, y+(box[1]+box[3])*h);
            if (endX <= a || endY <= c) return "offscreen|" + [l,top,r-l,bottom-top].join(",");
            return [(a-l)/(r-l),(c-top)/(bottom-top),(endX-a)/(r-l),(endY-c)/(bottom-top)].join(",") +
                "|" + [l,top,r-l,bottom-top].join(",");
        } catch (e) {
            if (String(e.message).indexOf("旋转角度") >= 0) throw e;
            return fallback;
        }
    }
    /** 源文件可以是已打开的 Photoshop 文档，也可以由调用方显式指定。 */
    function sourceDocument() {
        if (path) {
            var file = new File(path);
            if (!/\.psd$/i.test(path) || !file.exists) throw Error("找不到指定的 PSD 原件");
            for (var n = 0; n < app.documents.length; n++) {
                var item = app.documents[n];
                try { if (item.fullName.fsName === file.fsName) return item; } catch (_) {}
            }
            return app.open(file);
        }
        if (!app.documents.length) throw Error("请先在 Photoshop 打开分层原稿，再点 PS 回放");
        return app.activeDocument;
    }
    /** 只读当前活动层。文档切换、空层或画布外的元素不会被替换成全画布。 */
    function observe(expected) {
        if (!app.documents.length) return "wait";
        var doc = app.activeDocument;
        if (expected && doc.id !== expected) return "wait";
        var current = doc.activeLayer, parent = current, visible = true;
        while (parent && parent.typename !== "Document") {
            if (!parent.visible) { visible = false; break; }
            parent = parent.parent;
        }
        var box = visible ? region(current, doc, true) : null;
        var view = project(box || [0,0,1,1], doc).split("|");
        if (!view[1]) return "error|无法定位 PS 画布，请检查缩放、视图及屏幕范围";
        // 同一图层内的文字、笔触也可能改变，历史 ID 不可用时仍可按边界变化跟随。
        var revision = 0;
        try {
            var ref = new ActionReference(), sid = stringIDToTypeID;
            ref.putEnumerated(sid("historyState"),sid("ordinal"),sid("targetEnum"));
            revision = executeActionGet(ref).getInteger(sid("ID"));
        } catch (_) {}
        var area = box ? view[0] : "offscreen";
        var title=box?current.name:"";
        try {if(box&&displayMode==="team"&&current.kind===LayerKind.TEXT)title="文字 "+title;}catch(_){}
        return [doc.id, encodeURIComponent(title),
            [area,current.id,views.key,revision].join(";"),view[1]].join("|");
    }
    /** 获取当前文档历史编号。回放期间检测用户编辑，不在被修改的演示文档上继续执行。 */
    function historyKey() {
        var sid = stringIDToTypeID, ref = new ActionReference();
        ref.putEnumerated(sid("historyState"),sid("ordinal"),sid("targetEnum"));
        return executeActionGet(ref).getInteger(sid("ID"));
    }
    /** 自底向上记录可见子层，保留蒙版、剪贴关系和原有图层组，仅改变出场时间。 */
    function collect(container, doc, jobs) {
        var items = container.layers;
        for (var n = items.length-1; n >= 0; n--) {
            var item = items[n];
            if (!item.visible) continue;
            if (item.typename === "LayerSet") { collect(item, doc, jobs); continue; }
            if (jobs.length >= 512) throw Error("协作回放支持最多 512 个可见图层，请分段展示");
            var b = region(item,doc);
            jobs.push({id:item.id,rank:jobs.length,box:b});
        }
    }
    /** 全页底图先出，同一高度按原始层序，再按从上到下的顺序推进。 */
    function orderPage(jobs) {
        jobs.sort(function (a,b) {
            return a.box[1]-b.box[1] || a.rank-b.rank;
        });
    }
    /** 原稿本来就按页面分区叠放时沿用播放器层序，跨屏倒序的工程仍从上向下回放。 */
    function playbackOrder(jobs,aspect) {
        var maxTop=0;
        for(var i=0;i<jobs.length;i++){
            var y=jobs[i].box[1];
            if((maxTop-y)*aspect>.52){orderPage(jobs);return;}
            maxTop=Math.max(maxTop,y);
        }
    }
    /** 同一屏的相邻独立目标并行框选。背景单独铺底，跨段或重合的对象留给下一次。 */
    function groupSize(jobs, aspect) {
        var limit = Math.min(jobs.length,3), n, k;
        for (n=1; n<limit; n++) {
            var b = jobs[n].box;
            if ((b[1]-jobs[0].box[1])*aspect > .28) break;
            for (k=0; k<n; k++) {
                var a = jobs[k].box;
                if (a[2]*a[3]>.70 || Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])+Math.abs(a[3]-b[3])<.008) return n;
            }
        }
        return n;
    }
    /** 只向当前独立演示副本发送可见性命令，不更改原稿图层。 */
    function displayLayers(jobs, count, show) {
        var sid=stringIDToTypeID, cmd=new ActionDescriptor(), list=new ActionList();
        for(var n=0;n<count;n++){
            var ref=new ActionReference();
            ref.putIdentifier(sid("layer"),jobs[n].id);
            list.putReference(ref);
        }
        cmd.putList(sid("null"),list);
        executeAction(sid(show?"show":"hide"),cmd,DialogModes.NO);
        if(show){
            // 仅选中副本里刚显示的图层，让 PS 右侧图层面板同步跟进。
            var select=new ActionDescriptor(), current=new ActionReference();
            current.putIdentifier(sid("layer"),jobs[count-1].id);
            select.putReference(sid("null"),current);
            select.putBoolean(sid("makeVisible"),false);
            executeAction(sid("select"),select,DialogModes.NO);
        }
    }
    /** 每次只读取排在前面的图层名称，不把名称放入原生会话标识。 */
    function layerTitle(job) {
        var sid=stringIDToTypeID, ref=new ActionReference();
        ref.putProperty(sid("property"),sid("name"));
        ref.putIdentifier(sid("layer"),job.id);
        var label=executeActionGet(ref).getString(sid("name"));
        // 图层名可以只是正文，优先读取原生文字类型，不提取文字内容。
        try {
            var kind=new ActionReference();
            kind.putProperty(sid("property"),sid("layerKind"));
            kind.putIdentifier(sid("layer"),job.id);
            if(executeActionGet(kind).getInteger(sid("layerKind"))===3)label="文字 "+label;
        }catch(_){}
        return encodeURIComponent(label);
    }
    /** 仅在回放副本定位长图，宿主无法定位时退回适合屏幕的视图。 */
    function setView(name, x, y) {
        var sid=stringIDToTypeID, ref=new ActionReference(), cmd=new ActionDescriptor(), value=new ActionDescriptor();
        ref.putProperty(sid("property"),sid(name));
        ref.putEnumerated(sid("document"),sid("ordinal"),sid("targetEnum"));
        cmd.putReference(sid("null"),ref);
        if(name==="zoom")value.putDouble(sid(name),x);
        else {
            value.putUnitDouble(sid("horizontal"),sid("distanceUnit"),x);
            value.putUnitDouble(sid("vertical"),sid("distanceUnit"),y);
        }
        cmd.putObject(sid("to"),sid(name),value);
        executeAction(sid("set"),cmd,DialogModes.NO);
        views={};
    }
    /** 以当前视口为准，从顶部开始。仅当下一行进入下方区域时才移动镜头。 */
    function followPage(doc, jobs, first) {
        var w=doc.width.as("px"),h=doc.height.as("px");

        try {
            project([0,0,1,1],doc);
            if(!views.key)return;
            var m=views.key.split(","),vh=m[7]-m[5],vw=m[6]-m[4];
            if(h/w<1.65){
                // 短画布按当前批次的联合范围对焦，避免镜头追着每个小图层来回跳。
                var l=1,t=1,r=0,b=0,limit=groupSize(jobs,h/w);
                for(var i=0;i<limit;i++){
                    var area=jobs[i].box;
                    l=Math.min(l,area[0]);t=Math.min(t,area[1]);
                    r=Math.max(r,area[0]+area[2]);b=Math.max(b,area[1]+area[3]);
                }
                var base=Math.min(vw/w,vh/h),zoom=Math.min(2,base*.88/Math.max(.65,r-l,b-t));
                if(first||Math.abs(m[2]/w-zoom)>.22*base){
                    setView("zoom",zoom);
                    project([0,0,1,1],doc);
                    m=views.key.split(",");
                }
                var cx=(l+r)*m[2]/2,cy=(t+b)*m[3]/2;
                if(first||Math.abs(cx-(m[4]-m[0]+vw/2))>vw*.2||Math.abs(cy-(m[5]-m[1]+vh/2))>vh*.18)
                    setView("center",cx,cy);
                if(project(jobs[0].box,doc).split("|")[0]==="offscreen")fit();
                return;
            }
            if(first){
                setView("zoom",Math.min(1,vw*.80/w,vh/Math.min(h,w*1.32)));
                project([0,0,1,1],doc);
                m=views.key.split(",");
            }
            var y=jobs[0].box[1]*m[3], top=m[5]-m[1];
            if(first||y-top>vh*.62||y<top-4){
                var start=Math.max(0,Math.min(m[3]-vh,y-vh*.14));
                setView("center",m[2]/2,start+vh/2);
            }
            if(project(jobs[0].box,doc).split("|")[0]==="offscreen")fit();
        } catch(_){fit();}
    }
    /** 长图演示结束恢复全貌，不改写用户偏好或原稿视图。 */
    function fit() {
        try {app.runMenuItem(stringIDToTypeID("fitOnScreen"));}catch(_){}
        views={};
    }
    /** 接续状态只有数字，包含文档、历史、批次和归一化边界。脚本不依赖全局持久引擎。 */
    function pageReplay() {
        var doc, jobs=[], n, k, parts, done=0, batch, item, encoded, first=!token, preview="", plan=[];
        var prepare=displayMode==="prepare", player=displayMode==="player";
        if(first){
            var original=sourceDocument();
            app.activeDocument=original;
            if(original.mode!==DocumentMode.RGB)throw Error("PS 回放暂时支持 RGB 原稿");
            // 只为已保存的本地 PSD 提供临时动画。未保存的文档不用磁盘旧版本。
            try {
                if(original.saved&&/\.psd$/i.test(original.fullName.fsName))
                    preview=encodeURIComponent(original.fullName.fsName);
            }catch(_){}
            doc=original.duplicate("CursorFlock · "+original.name);
            if(doc.id===original.id||app.activeDocument.id!==doc.id)throw Error("无法创建独立演示副本");
            try {
                collect(doc,doc,jobs);
                if(jobs.length<2)throw Error("分层回放需要至少两个可见图层");
                if(preview){
                    playbackOrder(jobs,doc.height.as("px")/doc.width.as("px"));
                    // 只返回栈序和边界供本地播放器核验，不回传额外图层名称或文件内容。
                    var bg=0;
                    try {bg=doc.backgroundLayer.id;}catch(_){}
                    for(n=0;n<jobs.length;n++){
                        item=jobs[n];
                        plan.push([item.rank,item.id===bg?1:0].concat(item.box).join(","));
                    }
                }else orderPage(jobs);
                displayLayers(jobs,jobs.length,false);
            }catch(e){
                doc.close(SaveOptions.DONOTSAVECHANGES);
                throw e;
            }
        }else{
            parts=token.split(",");
            doc=app.activeDocument;
            if(parts.length<10||(parts.length-5)%5!==0||Number(parts[0])!==doc.id||
               Number(parts[1])!==historyKey()||doc.activeLayer.id!==Number(parts[2]))
                throw Error("演示文档已切换或发生编辑，回放已停止");
            done=Number(parts[3]);batch=Number(parts[4]);
            for(n=5;n<parts.length;n+=5){
                item={id:Number(parts[n]),box:[]};
                for(k=1;k<=4;k++)item.box.push(Number(parts[n+k])/1000000);
                jobs.push(item);
            }
            var maxBatch=player?Math.ceil((done+jobs.length)/72):3;
            if(batch<1||batch>maxBatch||batch>jobs.length)throw Error("演示批次已失效");
            // 部分 PS 版本的历史编号会复用，再确认下一批仍是隐藏状态，拒绝重复提交。
            for(n=0;n<batch;n++){
                var sid=stringIDToTypeID, check=new ActionReference();
                check.putProperty(sid("property"),sid("visible"));
                check.putIdentifier(sid("layer"),jobs[n].id);
                if(executeActionGet(check).getBoolean(sid("visible")))throw Error("演示图层已被显示，回放已停止");
            }
            if(prepare){
                if(done!==0)throw Error("回放已开始，不能重新准备");
                fit();
            }else{
                displayLayers(jobs,batch,true);
                jobs.splice(0,batch);done+=batch;
                if(!jobs.length){if(!player)fit();return "done";}
            }
        }
        // 预览期间只更新真实图层面板，镜头交给同一条播放器时间轴。
        if(!prepare&&!player)followPage(doc,jobs,first);
        batch=prepare||player?Math.min(jobs.length,Math.ceil((done+jobs.length)/72)):
            groupSize(jobs,doc.height.as("px")/doc.width.as("px"));
        var active=project(jobs[0].box,doc).split("|"), queue=[active[0],done+","+batch];
        encoded=[doc.id,historyKey(),doc.activeLayer.id,done,batch];
        for(n=0;n<jobs.length;n++){
            item=jobs[n];encoded.push(item.id);
            for(k=0;k<4;k++)encoded.push(Math.max(k<2?0:1,Math.round(item.box[k]*1000000)));
            if(!prepare&&!player&&n>0&&n<8)queue.push(layerTitle(item)+":"+project(item.box,doc).split("|")[0]);
        }
        // 保留未裁剪的画布投影，跨屏素材按完整尺寸定位，不将整层压进可见部分。
        var screen="";
        if(views.key&&active[1]){
            var m=views.key.split(","),vw=m[6]-m[4],vh=m[7]-m[5];
            screen="#"+[(m[0]-m[4])/vw,(m[1]-m[5])/vh,m[2]/vw,m[3]/vh].join(",");
        }
        if(screen&&plan.length)screen+="#"+plan.join(";");
        return encoded.join(",")+"|"+(prepare||player?"":layerTitle(jobs[0]))+"|"+queue.join(";")+screen+"|"+active[1]+(preview?"|"+preview:"");

    }
    var source, target, i, index, args, layer, anchor, count, views = {};
    try {
        // 跟随请求一律在访问原稿、复制或创建文档的逻辑之前返回。
        if (String(token).indexOf("watch:") === 0) {
            if (!/^watch:[0-9]+$/.test(token) || path) return "error|跟随请求无效";
            return observe(Number(token.substring(6)));
        }
        // ExtendScript 对混合逻辑运算符的优先级不同于浏览器，首帧必须单独判定。
        if (displayMode === "team") return pageReplay();
        if (token&&(displayMode==="prepare"||displayMode==="player")) return pageReplay();
        if (!token) {
            source = sourceDocument();
            app.activeDocument = source;
            if (source.mode !== DocumentMode.RGB) throw Error("PS 回放暂时支持 RGB 原稿");
            index = nextIndex(source, source.layers.length - 1);
            if (nextIndex(source, index - 1) < 0) throw Error("请使用至少两个可见顶层对象的原稿，组作为整体展示");
            target = app.documents.add(source.width, source.height, source.resolution, "CursorFlock · " + source.name,
                NewDocumentMode.RGB, DocumentFill.TRANSPARENT, source.pixelAspectRatio, source.bitsPerChannel);
            count = 0;
            app.refresh();
        } else {
            args = token.split(",");
            for (i = 0; i < app.documents.length; i++) {
                if (app.documents[i].id === Number(args[0])) source = app.documents[i];
            }
            target = app.activeDocument;
            index = Number(args[2]);
            count = Number(args[5]);
            if (!source || source.id === target.id || target.id !== Number(args[1]) ||
                target.layers.length !== Math.max(1,count) || target.layers[0].id !== Number(args[4]))
                throw Error("演示文档已切换或图层已变化，联动已停止");
            layer = source.layers[index];
            if (layer.id !== Number(args[3]) || !layer.visible) throw Error("原稿图层已变化，联动已停止");
            anchor = target.layers[0];
            // 只移除本次新建的空白占位层。原件和演示文档均不保存。
            try {
                app.activeDocument = source;
                layer.duplicate(target, ElementPlacement.PLACEATBEGINNING);
            } finally { app.activeDocument = target; }
            if (!count && target.layers.length === 2 && anchor.id === Number(args[4])) anchor.remove();
            target.activeLayer = target.layers[0];
            count++;
            app.refresh();
            index = nextIndex(source, index - 1);
            if (index < 0) return "done";
        }
        layer = source.layers[index];
        // 下一层负责正式落层，后续图层只参与定位与预选。每轮只读一次视图矩阵。
        var current = project(region(layer, source), target).split("|");
        var queue = [current[0], count], j = index;
        for (var ahead = 1; ahead < 4; ahead++) {
            j = nextIndex(source, j - 1);
            if (j < 0) break;
            var future = source.layers[j];
            queue.push(encodeURIComponent(future.name) + ":" + project(region(future, source), target).split("|")[0]);
        }
        return [source.id, target.id, index, layer.id, target.layers[0].id, count].join(",") +
            "|" + encodeURIComponent(layer.name) + "|" + queue.join(";") + "|" + current[1];
    } catch (e) { return "error|" + e.message; }
})(arguments[0], arguments[1], arguments[2]);
