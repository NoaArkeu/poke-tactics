# Poke Kit 行走组件

[打开行走沙盒](http://100.85.221.100:8091/?poke_kit) · [返回大厅](http://100.85.221.100:8091/)

本目录位于 noark 的 /DATA/Documents/mechanic-lab/shared/poke_kit。组件只依赖浏览器的 Canvas 2D 与 ES Module。沙盒加载用户提供的 100 只精灵，每个物种使用图鉴中的 name_zh。特性、招牌招式和面板是原型配置，页面仅演示行走与动作，不执行伤害或特性结算。

## 最小接入

以下示例假定本地静态站点的根目录是 mechanic-lab，调用页面位于 prototypes/你的项目/index.html，页面中有一个宽高为 800 × 480 的 canvas。8091 大厅只公开固定路径，其离线打包方式见后文。

```js
import {loadKit, PokeSprite, stepUnits} from '../../shared/poke_kit/poke_sprite.js';

const ctx = document.querySelector('canvas').getContext('2d');
const kit = await loadKit({ids: ['0001','0148']});
const units = ['0001','0148'].map((id, i) => new PokeSprite(kit, id, {
  x: 100 + i * 92, y: 150, scale: 3, selected: true, hp: 1, energy: 0.45
}));
units.forEach((u, i) => u.moveTo(430 + i * 92, 310));
const bounds = {left: 45, right: 755, top: 105, bottom: 450};
let prior = performance.now();
function draw(now) {
  stepUnits(units, (now - prior) / 1000, bounds);
  prior = now;
  ctx.clearRect(0, 0, 800, 480);
  for (const u of units.slice().sort((a,b) => a.y - b.y)) u.draw(ctx);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
```

## 接口与坐标

| 接口 | 约定 |
| --- | --- |
| loadKit({ids, base, manifest, dex, images}) | 参数均可省。默认相对模块加载 JSON 和 PNG。base 为结尾带斜杠的目录。传入清单、图鉴与按相对路径索引的 data URL 表可完全内嵌。返回 units、imagesLoaded、errors、manifest、dex。 |
| new PokeSprite(kit, id, options) | id 为四位字符串。x、y 表示脚底中心，向右和向下为正。scale 为正整数。hp、energy 各取 0 到 1。 |
| direction8(vx, vy, previous) | 零速度保留朝向。方向行由清单映射，默认从南向西南依次到东南。 |
| u.moveTo(x, y)、u.stop() | 设置绝对目标或停止。速度单位为画布像素每秒。 |
| stepUnits(units, dt, bounds) | 批量移动和分离。dt 单位为秒，最多推进 0.1 秒，子步不超过 1/60 秒。边界限制脚底中心。拥挤时允许在可达位置停下，不能保证精确落在原编队槽位。 |
| u.update(dt, vx, vy) | 直接控制速度时使用，取消自动寻路目标。速度输入持续有效，停止时传 0、0。自行更新后可调用 separateUnits，避免同帧重复 stepUnits。 |
| u.play('attack')、u.play('hurt') | 播放一次后按当前速度返回 idle 或 walk。u.action、u.frame、u.facing、u.clip.sheet_action 分别表示逻辑动作、帧、朝向和实际表。 |
| u.draw(ctx, {bars, shadow, ring}) | 整数像素取整，绘图期间关闭平滑，结束后恢复 Canvas 状态。默认绘制双条和阴影，选中时显示脚圈。u.contains(x,y) 提供点选检测。 |
| separateUnits(units, bounds, passes, strength) | 就地修正 x、y。默认 4 轮，强度 0.72。半径由 collision_radius 与贴图高度共同决定，随后乘以 scale。 |

## 数据层与素材

- 物种编号为四位字符串。0080 呆壳兽的属性为水、超能力，特性为再生力，定位为后排脱战高回复盾牌/辅助。射程、移速、碰撞半径和招牌招式为沙盒配置。
- 当前清单引用 100 份 AnimData.xml 和 399 张独立 PNG。Walk、Attack、Hurt 各 100 张，Idle 99 张。0148 哈克龙的 Idle 按 XML 的 CopyOf 复用 Walk。每张表按南、东南、东、东北、北、西北、西、西南逐行排列。
- sprite_manifest.json 的 units 保存动作表路径、SHA-256、帧宽高、帧时长、方向和回退。60 tick 对应一秒。inventory/index.json 保存固定版本 92ea6d78 的 Git 对象标识。其中 87 张 PNG 与仓库匹配，其余 312 张按本地素材核验。0591 败露球菇和 1002 古剑豹各有四张八方向动作表。当前资源包使用的静态图数量为零。
- 模块以待机图各方向有效像素底部的中位数计算脚底锚点。按相对帧中心的偏移对齐所有动作。大体型单位按贴图高度适当扩大碰撞半径并在编队时预留空间。

## 导入与验收

左键点选或拖动框选，Shift 加选，右键移动。A 攻击，H 受击，Q 全选或取消，Z 切换倍率，R 归位，Esc 取消。window.pokeKitSnapshot() 返回当前渲染单位的状态副本。

在 noark 项目根目录运行本地导入，随后构建沙盒和 Seed A 的候选页面并预验收。

~~~sh
python3 -B scripts/fetch_poke_kit.py --local /DATA/Documents/mechanic-lab/.runtime/user_sprites
python3 -B .runtime/poke_tactics/pack.py
node .runtime/poke_tactics/accept.mjs --staged
~~~

.runtime/poke_kit/offline.html 是行走沙盒的离线页面。大厅读取 poke-kit-pack。正式入口与 Seed A 使用同一套无头 Chromium 验收流程，复验命令见 prototypes/poke_tactics/README.md。沙盒的图像、动作和渲染记录位于 .runtime/poke_kit/acceptance.json 和 live-current.png。
