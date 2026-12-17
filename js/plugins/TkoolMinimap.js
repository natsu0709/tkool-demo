//=============================================================================
// TkoolMinimap.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc 今いるマップのミニマップを画面の隅に表示します（Mキーで表示/非表示）。
 * @author Claude
 *
 * @param position
 * @text 表示位置
 * @type select
 * @option 右上
 * @value topRight
 * @option 左上
 * @value topLeft
 * @option 右下
 * @value bottomRight
 * @option 左下
 * @value bottomLeft
 * @default topLeft
 *
 * @param maxWidth
 * @text 最大の幅（px）
 * @type number
 * @min 60
 * @default 240
 *
 * @param maxHeight
 * @text 最大の高さ（px）
 * @type number
 * @min 60
 * @default 180
 *
 * @param maxCellSize
 * @text 1マスの最大サイズ（px）
 * @desc 小さい部屋のマップが大きくなりすぎないようにする上限です。
 * @type number
 * @min 1
 * @default 8
 *
 * @param opacity
 * @text 不透明度（0〜255）
 * @type number
 * @min 0
 * @max 255
 * @default 230
 *
 * @param startVisible
 * @text 最初から表示する
 * @type boolean
 * @on 表示する
 * @off 隠しておく
 * @default true
 *
 * @param toggleKey
 * @text 表示切り替えキー
 * @desc アルファベット1文字（初期値 M）。
 * @default M
 *
 * @param showMapName
 * @text マップ名を表示
 * @type boolean
 * @default true
 *
 * @command show
 * @text ミニマップを表示
 *
 * @command hide
 * @text ミニマップを隠す
 *
 * @help
 * 今いるマップ全体を小さく描いて、画面の隅に表示します。
 *
 * ・地面の色は、そのマスに置かれているタイルの色から自動で作ります。
 * ・通れないマスは暗めに表示します。
 * ・赤い点：プレイヤー
 * ・黄色い点：人物（キャラ画像のあるイベント）
 * ・水色の四角：場所移動イベント（出入口）
 *
 * キーボードの M キー（設定で変更可）で表示/非表示を切り替えます。
 * プラグインコマンド「ミニマップを表示／隠す」でも切り替えられます。
 *
 * マップのメモ欄に <noMinimap> と書くと、そのマップでは表示しません。
 */

(() => {
    "use strict";
    const PLUGIN = "TkoolMinimap";
    const prm = PluginManager.parameters(PLUGIN);
    const POS = prm.position || "topLeft";
    const MAX_W = Number(prm.maxWidth || 240);
    const MAX_H = Number(prm.maxHeight || 180);
    const MAX_CELL = Number(prm.maxCellSize || 8);
    const OPACITY = Number(prm.opacity || 230);
    const START_VISIBLE = prm.startVisible !== "false";
    const SHOW_NAME = prm.showMapName !== "false";
    const KEY_NAME = "tkoolMinimap";
    const keyChar = String(prm.toggleKey || "M").trim().toUpperCase().charAt(0) || "M";
    Input.keyMapper[keyChar.charCodeAt(0)] = KEY_NAME;

    PluginManager.registerCommand(PLUGIN, "show", () => { $gameSystem._tkoolMinimapVisible = true; });
    PluginManager.registerCommand(PLUGIN, "hide", () => { $gameSystem._tkoolMinimapVisible = false; });

    const _Game_System_initialize = Game_System.prototype.initialize;
    Game_System.prototype.initialize = function() {
        _Game_System_initialize.call(this);
        this._tkoolMinimapVisible = START_VISIBLE;
    };
    function minimapVisible() {
        if ($gameSystem._tkoolMinimapVisible === undefined) $gameSystem._tkoolMinimapVisible = START_VISIBLE;
        return $gameSystem._tkoolMinimapVisible;
    }

    //-------------------------------------------------------------------------
    // タイルの代表色
    const colorCache = new Map();

    function tileSource(tileId) {
        // [setNumber, sx, sy, isFloorAutotile]
        if (Tilemap.isAutotile(tileId)) {
            const kind = Tilemap.getAutotileKind(tileId);
            const tx = kind % 8;
            const ty = Math.floor(kind / 8);
            let set = 0, bx = 0, by = 0, floor = true;
            if (Tilemap.isTileA1(tileId)) {
                set = 0;
                if (kind === 0) { bx = 0; by = 0; }
                else if (kind === 1) { bx = 0; by = 3; }
                else if (kind === 2) { bx = 6; by = 0; }
                else if (kind === 3) { bx = 6; by = 3; }
                else {
                    bx = Math.floor(tx / 4) * 8;
                    by = ty * 6 + (Math.floor(tx / 2) % 2) * 3;
                    if (kind % 2 === 1) { bx += 6; floor = false; }
                }
            } else if (Tilemap.isTileA2(tileId)) {
                set = 1; bx = tx * 2; by = (ty - 2) * 3;
            } else if (Tilemap.isTileA3(tileId)) {
                set = 2; bx = tx * 2; by = (ty - 6) * 2; floor = false;
            } else {
                set = 3; bx = tx * 2; by = Math.floor((ty - 10) * 2.5 + (ty % 2 === 1 ? 0.5 : 0));
                if (ty % 2 === 1) floor = false;
            }
            // 床型は下の2x2（中身）の中央、壁型は2x2の中央を見る
            const sx = bx * 48 + 24;
            const sy = by * 48 + (floor ? 48 : 0) + 24;
            return [set, sx, sy];
        }
        if (Tilemap.isTileA5(tileId)) {
            const i = tileId - Tilemap.TILE_ID_A5;
            return [4, (i % 8) * 48, Math.floor(i / 8) * 48];
        }
        const set = 5 + Math.floor(tileId / 256);
        const sx = ((Math.floor(tileId / 128) % 2) * 8 + (tileId % 8)) * 48;
        const sy = (Math.floor((tileId % 256) / 8) % 16) * 48;
        return [set, sx, sy];
    }

    function tileColor(tileId) {
        const [set, sx, sy] = tileSource(tileId);
        const name = $gameMap.tileset().tilesetNames[set];
        if (!name) return null;
        const key = name + ":" + sx + ":" + sy;
        if (colorCache.has(key)) return colorCache.get(key);
        const bitmap = ImageManager.loadTileset(name);
        if (!bitmap.isReady()) return undefined; // まだ読み込み中
        let result = null;
        try {
            const data = bitmap.context.getImageData(sx, sy, 48, 48).data;
            let r = 0, g = 0, b = 0, a = 0;
            for (let i = 0; i < data.length; i += 16) {
                const al = data[i + 3] / 255;
                r += data[i] * al; g += data[i + 1] * al; b += data[i + 2] * al; a += al;
            }
            const coverage = a / (data.length / 16);
            if (coverage >= 0.35) result = [r / a, g / a, b / a];
        } catch (e) {
            result = null;
        }
        colorCache.set(key, result);
        return result;
    }

    function cellColor(x, y) {
        let color = null;
        for (let z = 3; z >= 0 && !color; z--) {
            const id = $gameMap.tileId(x, y, z);
            if (id > 0) {
                const c = tileColor(id);
                if (c === undefined) return undefined;
                if (c) color = c;
            }
        }
        if (!color) color = [20, 20, 20];
        const blocked = [2, 4, 6, 8].every(d => !$gameMap.isPassable(x, y, d));
        const k = blocked ? 0.6 : 1.0;
        return `rgb(${Math.round(color[0] * k)},${Math.round(color[1] * k)},${Math.round(color[2] * k)})`;
    }

    //-------------------------------------------------------------------------
    // ミニマップ本体
    class Sprite_TkoolMinimap extends Sprite {
        initialize() {
            super.initialize();
            this._mapId = 0;
            this._built = false;
            this._overlayKey = "";
            this._cell = 1;
            this.opacity = 0;
            this._base = new Sprite();
            this._overlay = new Sprite();
            this.addChild(this._base);
            this.addChild(this._overlay);
        }

        layout() {
            const w = $gameMap.width(), h = $gameMap.height();
            const nameH = SHOW_NAME ? 22 : 0;
            this._cell = Math.max(1, Math.min(MAX_CELL, Math.floor(Math.min(MAX_W / w, MAX_H / h))));
            this._pad = 6;
            this._nameH = nameH;
            const bw = w * this._cell + this._pad * 2;
            const bh = h * this._cell + this._pad * 2 + nameH;
            const m = 8;
            // タッチ操作のメニューボタン（右上）と重ならないよう、右上に置くときはボタンの分だけ下げる
            const topM = ConfigManager.touchUI && POS === "topRight" ? 56 : m;
            this.x = POS.includes("Right") ? Graphics.boxWidth - bw - m : m;
            this.y = POS.includes("bottom") ? Graphics.boxHeight - bh - m : topM;
            this._bw = bw; this._bh = bh;
        }

        build() {
            this.layout();
            const w = $gameMap.width(), h = $gameMap.height(), c = this._cell, p = this._pad;
            const bmp = new Bitmap(this._bw, this._bh);
            bmp.fillRect(0, 0, this._bw, this._bh, "rgba(0,0,0,0.55)");
            if (SHOW_NAME) {
                bmp.fontSize = 14;
                const info = $dataMapInfos[$gameMap.mapId()];
                const name = $gameMap.displayName() || (info ? info.name : "");
                bmp.drawText(name, p, 2, this._bw - p * 2, this._nameH - 2, "left");
            }
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const col = cellColor(x, y);
                    if (col === undefined) return false; // タイル画像がまだ
                    bmp.fillRect(p + x * c, p + this._nameH + y * c, c, c, col);
                }
            }
            // 枠線
            bmp.fillRect(0, 0, this._bw, 1, "rgba(255,255,255,0.6)");
            bmp.fillRect(0, this._bh - 1, this._bw, 1, "rgba(255,255,255,0.6)");
            bmp.fillRect(0, 0, 1, this._bh, "rgba(255,255,255,0.6)");
            bmp.fillRect(this._bw - 1, 0, 1, this._bh, "rgba(255,255,255,0.6)");
            this._base.bitmap = bmp;
            this._overlay.bitmap = new Bitmap(this._bw, this._bh);
            this._overlayKey = "";
            this._built = true;
            return true;
        }

        isExit(ev) {
            const page = ev.page();
            return !!(page && page.list.some(cmd => cmd.code === 201));
        }

        refreshOverlay() {
            const evs = $gameMap.events().filter(e => !e._erased && e.page());
            const key = [$gamePlayer.x, $gamePlayer.y, Math.floor(Graphics.frameCount / 30) % 2]
                .concat(evs.map(e => `${e.eventId()}:${e.x},${e.y}:${e.characterName()}`)).join("|");
            if (key === this._overlayKey) return;
            this._overlayKey = key;
            const bmp = this._overlay.bitmap, c = this._cell, p = this._pad, top = p + this._nameH;
            bmp.clear();
            const dot = Math.max(2, c);
            for (const e of evs) {
                const ex = p + e.x * c, ey = top + e.y * c;
                if (this.isExit(e)) {
                    bmp.fillRect(ex, ey, c, c, "rgba(120,220,255,0.9)");
                } else if (e.characterName() && !e.characterName().startsWith("!")) {
                    bmp.fillRect(ex + (c - dot) / 2, ey + (c - dot) / 2, dot, dot, "#ffe14d");
                }
            }
            const blink = Math.floor(Graphics.frameCount / 30) % 2 === 0;
            const ps = Math.max(3, c + 2);
            const px = p + $gamePlayer.x * c + (c - ps) / 2, py = top + $gamePlayer.y * c + (c - ps) / 2;
            bmp.fillRect(px - 1, py - 1, ps + 2, ps + 2, "#ffffff");
            bmp.fillRect(px, py, ps, ps, blink ? "#ff3030" : "#c00000");
        }

        update() {
            super.update();
            if ($gameMap.mapId() !== this._mapId) {
                this._mapId = $gameMap.mapId();
                this._built = false;
            }
            const noMap = $dataMap && $dataMap.meta && $dataMap.meta.noMinimap;
            const want = minimapVisible() && !noMap;
            if (want && !this._built) this.build();
            if (!want || !this._built) {
                this.opacity = 0;
                return;
            }
            this.refreshOverlay();
            // プレイヤーがミニマップの下にいるときは薄くする
            const sx = $gamePlayer.screenX(), sy = $gamePlayer.screenY();
            const under = sx > this.x - 24 && sx < this.x + this._bw + 24 && sy > this.y && sy < this.y + this._bh + 48;
            const target = under ? Math.min(OPACITY, 90) : OPACITY;
            this.opacity += Math.sign(target - this.opacity) * Math.min(16, Math.abs(target - this.opacity));
        }
    }

    //-------------------------------------------------------------------------
    // Scene_Map に組み込む
    const _Scene_Map_createDisplayObjects = Scene_Map.prototype.createDisplayObjects;
    Scene_Map.prototype.createDisplayObjects = function() {
        _Scene_Map_createDisplayObjects.call(this);
        this._tkoolMinimap = new Sprite_TkoolMinimap();
        this.addChild(this._tkoolMinimap);
        // メッセージなどのウィンドウより下に置く
        if (this._windowLayer) {
            this.removeChild(this._tkoolMinimap);
            this.addChildAt(this._tkoolMinimap, this.children.indexOf(this._windowLayer));
        }
    };

    const _Scene_Map_update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _Scene_Map_update.call(this);
        if (Input.isTriggered(KEY_NAME) && !$gameMessage.isBusy()) {
            $gameSystem._tkoolMinimapVisible = !minimapVisible();
        }
    };
})();
