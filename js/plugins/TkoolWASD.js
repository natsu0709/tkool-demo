//=============================================================================
// TkoolWASD.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc WASDキーで移動できるようにします（矢印キーもそのまま使えます）。
 * @author Claude
 *
 * @help
 * W：上　A：左　S：下　D：右
 *
 * ツクールの初期設定では W キーは「次のページ（PageDown）」に割り当てられています。
 * W を上移動に使うため、次のページは E キーに移します（前のページは Q のまま）。
 * メニューでキャラを切り替えるときは Q / E を使ってください。
 */

(() => {
    "use strict";
    Input.keyMapper[87] = "up";       // W
    Input.keyMapper[65] = "left";     // A
    Input.keyMapper[83] = "down";     // S
    Input.keyMapper[68] = "right";    // D
    Input.keyMapper[69] = "pagedown"; // E（W の代わり）
})();
