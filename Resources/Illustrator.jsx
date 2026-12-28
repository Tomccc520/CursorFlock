/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
/** 仅从 Illustrator 的当前视图和选中对象读取位置。工作区由用户一次性框选。 */
(function (token) {
    /** 将对象身份转为当前动画的数字索引，不在任务日志中保存路径或对象名称。 */
    function indexOf(value) {
        var i, n = 1, s = String(value);
        for (i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 2147483647;
        return n + 1;
    }
    /** 将左上、右下边界变换为可见工作区的归一化坐标。旋转视图单独拒绝。 */
    function visible(item, view) {
        var b = item.visibleBounds;
        if (!b || b.length !== 4 || item.hidden) return null;
        var w = view[2] - view[0], h = view[3] - view[1];
        if (!w || !h) return null;
        var x = Math.max(0, (b[0] - view[0]) / w), y = Math.max(0, (b[1] - view[1]) / h);
        var r = Math.min(1, (b[2] - view[0]) / w), d = Math.min(1, (b[3] - view[1]) / h);
        if (r < x || d < y || x >= 1 || y >= 1) return null;
        return [x,y,Math.min(1-x,Math.max(.001,r-x)),Math.min(1-y,Math.max(.001,d-y))].join(",");
    }
    try {
        if (!/^watch:[0-9]+$/.test(token)) return "error|只允许只读跟随";
        if (!app.documents.length) return "wait";
        var doc = app.activeDocument, identity = doc.name;
        try { identity = doc.fullName.fsName || identity; } catch (_) {}
        var id = indexOf(identity), expected = Number(token.substring(6));
        if (expected && id !== expected) return "wait";
        var v = doc.activeView || doc.views[0], view = v.bounds;
        if (Math.abs(v.rotateAngle || 0) > .001) return "error|请先将 Illustrator 视图旋转恢复为零";
        var selection = doc.selection || [], queue = [], label = "", i;
        // 多选中保留八个可见目标。没有选择时清空光标，不凭空推断正在编辑的图形。
        for (i = 0; i < Math.min(selection.length, 32) && queue.length < 8; i++) {
            var obj = selection[i], area;
            try { area = visible(obj, view); } catch (_) { continue; }
            if (!area) continue;
            var kind = obj.typename, key = indexOf(obj.uuid || (kind + ":" + i));
            var name = encodeURIComponent(kind === "TextFrame" ? "文字" : obj.name || (kind === "PlacedItem" ? "置入" : "图形"));
            if (!queue.length) {
                label = name;
                queue.push([area,key,view.join(","),kind].join(";"));
            } else queue.push([key,area,name].join(":"));
        }
        return id + "|" + label + "|" + queue.join("#") + "|";
    } catch (e) { return "error|无法读取 Illustrator 视图，请检查当前文档"; }
})(arguments[0])
