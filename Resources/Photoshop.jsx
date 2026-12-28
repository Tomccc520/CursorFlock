/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
/** 每次只让 Photoshop 添加一层。宿主保存文档和图层 ID，网页只能请求继续。 */
(function (path, token) {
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
        return [doc.id, box ? encodeURIComponent(current.name) : "",
            [area,current.id,views.key,revision].join(";"),view[1]].join("|");
    }
    var source, target, i, index, args, layer, anchor, count, views = {};
    try {
        // 跟随请求一律在访问原稿、复制或创建文档的逻辑之前返回。
        if (String(token).indexOf("watch:") === 0) {
            if (!/^watch:[0-9]+$/.test(token) || path) return "error|跟随请求无效";
            return observe(Number(token.substring(6)));
        }
        if (!token) {
            source = sourceDocument();
            app.activeDocument = source;
            if (source.mode !== DocumentMode.RGB) throw Error("PS 联动暂时支持 RGB 原稿");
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
        // 下一层负责正式落层，后续三层同时定位与预选。每轮只读一次视图矩阵。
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
})(arguments[0], arguments[1]);
