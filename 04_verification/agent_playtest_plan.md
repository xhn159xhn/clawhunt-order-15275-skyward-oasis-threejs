# 浮空绿洲：云屿工坊（Skyward Oasis: Cloudstead）— 试玩计划与验收指南

> 适用项目：Order #15275 · `Skyward Oasis: Cloudstead`（Three.js v0.170 + TypeScript + Vite 6，100% 本地程序化 3D 与 Web Audio，零外部 CDN）  
> 验证体系：Node 22 原生 ESM 60Hz `OasisSim` 核心逻辑测试（`T01..T09`） + **零外部依赖 Node 22 无头 Chromium SwiftShader WebGL2 CDP E2E**（`G01..G12`）

---

## 一、操作说明（Controls & UI Reference）

### 1.1 键盘快捷键一览

| 按键 | 功能说明 | 行为与数值细节 |
| :--- | :--- | :--- |
| `1` | 选择建造：**集露水塔** (`dew_tower`) | 建造成本 `25` 浮石 / `0` 净水；耐久 `110`；耗电 `2`；产出 `+3.6 净水/s`（位于或正交邻接 `dew_spring` 时提升至 `+4.8/s`；缺电时 `-50%`） |
| `2` | 选择建造：**风力涡轮** (`wind_turbine`) | 建造成本 `30` 浮石 / `10` 净水；耐久 `100`；耗电 `0`；供电 `+5`（沙暴高风期间提升至 `+7`） |
| `3` | 选择建造：**护风屏障墙** (`windbreak_wall`) | 建造成本 `20` 浮石 / `0` 净水；耐久 `220`；耗电 `0`；保护半径 `3.0` 格内所有建筑与中央核心，沙暴侵蚀伤害降低 **`60%`**（仅承受 `×0.40`） |
| `4` | 选择建造：**生态净化节点** (`eco_purifier`) | 建造成本 `45` 浮石 / `25` 净水；耐久 `140`；耗电 `3`；为生态穹顶充能 `+2.4%/s`（缺电时减半至 `+1.2%/s`） |
| `Escape` | 切换至**采集 / 选中模式** | 退出建筑放置预览；此模式下点击资源点可手动采集，点击已建建筑可选中以执行维修或拆除 |
| `F` | **维修**（Fix）受损目标 | 消耗 `{ stone: 10, water: 5 }`；若当前选中受损建筑则恢复 `+60 HP`（上限 `maxHp`）；若未选中建筑且中央生态中枢受损，则恢复核心 `+80 HP`（上限 `400`） |
| `X` | **拆除**当前选中建筑 | 移除建筑、释放对应格点、立即重算电力与护风覆盖，并精确返还 **`50%`** 建造成本（`Math.floor(cost * 0.5)` 浮石与净水） |
| `W / A / S / D` | 3D 镜头**平移**（Pan） | 沿当前视角水平面确定性移动相机目标点 `(camera.targetX, camera.targetZ)` |
| `Q / E` | 3D 镜头**水平环绕旋转**（Orbit Yaw） | 顺/逆时针确定性调整相机偏航角 `camera.yaw` |
| `鼠标滚轮 (Wheel)` | 3D 镜头**缩放**（Zoom） | 确定性拉近或拉远相机焦距 `camera.zoom` |
| `M` | **静音开关**（Mute Toggle） | 翻转程序化 Web Audio 合成器的 `muted` 状态（`false <-> true`），无头环境下零异常 |
| `R` | **重新开始**（Restart） | 无论在游玩、胜利还是失败状态，一键洁净重置回第 1 周期晴空初始状态 |

### 1.2 3D Raycaster 鼠标悬停与点击交互

- **实时格点高亮预览**：在 `16×16` 阶梯浮空岛（列 `x = 0..15`、行 `z = 0..15`，格宽 `1.0`）上移动鼠标时，Three.js `Raycaster` 将光标投射至对应地格并更新 `hoveredTile`：
  - **绿色高亮**：建造模式下目标格点合法（空地、非中央 `2×2` 生态中枢占格且资源充足）。
  - **红色高亮**：建造模式下目标格点非法（已被建筑或中枢占用、或浮石/净水不足），点击将被安全拒绝并写入 `lastRejectionReason`。
- **采集模式（`Escape`）点击**：
  - 点击 6 处浮石露头（`stone_outcrop`）立即获得 **`+14` 浮石**。
  - 点击 6 处露泉节点（`dew_spring`）立即获得 **`+14` 净水**。
  - 点击已建建筑选中该建筑（更新 `selectedTile`），随后可按 `F` 维修或按 `X` 拆除。
  - 点击空地或中央核心可取消建筑选中，便于直接按 `F` 维修中央生态中枢。

### 1.3 HTML DOM HUD 面板与按钮说明

界面采用高对比度轻量化 HTML DOM 覆盖层叠加于 WebGL2 画布之上：
- **顶部状态栏**：浮石（`stone`）、净水（`water`）实时读数；风电供需（`powerSupply / powerDemand`）及缺电红灯警示（`powerDeficit`）；当前周期（`Cycle 1/3..3/3`）、天气状态（晴空 `clear` / 沙暴 `storm`）与倒计时进度条；中央生态中枢耐久条（`coreHp / 400`）与护风标识（`coreShielded`）；生态穹顶修复进度条（`domeProgress: 0%..100%`）。
- **底部工坊操作栏**：建筑面板按钮（`1` 集露水塔、`2` 风力涡轮、`3` 护风屏障墙、`4` 生态净化节点）、采集/选中按钮（`Escape`）、维修按钮（`F`）、拆除按钮（`X`）、静音按钮（`M`）、重开按钮（`R`）。
- **结算浮层**：达成胜利（`phase === 'victory'`）或失败（`phase === 'defeat'`，标明 `core_collapsed` 或 `water_depleted`）时弹出清晰结算摘要与重开按钮。

### 1.4 只读遥测快照与确定性验证桥接接口

- **`window.__GAME_STATE__`（每帧冻结的只读快照）**：
  ```text
  {
    phase, defeatReason, cycle, weather, weatherTimer, stormsSurvived, stormIntensity,
    muted, selectedBuildType, hoveredTile, selectedTile,
    camera: { yaw, zoom, targetX, targetZ },
    resources: { stone, water },
    powerSupply, powerDemand, powerDeficit,
    coreHp, coreMaxHp, coreShielded, waterDepletedSec, domeProgress,
    structureCount, structuresByType, shieldedStructureCount, damagedStructureCount,
    lastRejectionReason, tick, seed
  }
  ```
- **`window.__GAME_API__`（仅供确定性种子同步、步进与 3D 屏幕坐标投影的 CDP 辅助接口）**：
  - `setSeed(n)`：设定确定性随机种子。
  - `stepTicks(n)`：以固定 `60Hz` 步长推进 `n` 帧模拟逻辑。
  - `projectTileToScreen(tx, tz)`：将指定 `(tx, tz)` 3D 格点中心投影为当前视口 `(x, y)` 像素坐标。
  - `getButtonPos(id)`：返回对应 HUD 按钮的视口中心坐标。
  - `triggerFastForwardToStorm(cycleNum?)` / `triggerFastForwardToClear(cycleNum?)`：快进至指定周期的沙暴或晴空阶段用于确定性验证。
  - `reset(seed?)`：执行洁净重置并可选指定新种子。

---

## 二、试玩目标与分步通关路线（Playtest Objectives & Step-by-Step Walkthrough）

### 2.1 初始岛屿地理与确定性资源点布局

- **阶梯地形**：`16×16` 网格，外缘圈（`tx <= 1 || tx >= 14 || tz <= 1 || tz >= 14`）高程 `y = 0.0`；中层台地 `y = 0.25`；内圈圣所（`tx ∈ [5..10], tz ∈ [5..10]`）高程 `y = 0.5`。
- **中央生态中枢（不可拆除 `2×2`）**：占据 `(7,7), (8,7), (7,8), (8,8)`，初始 `coreHp = 400 / 400`，自带基础供电 `+2`，基础净水维护消耗 `-1.2/s`（沙暴期翻倍至 `-2.4/s`）。
- **初始资源**：`{ stone: 140, water: 100 }`。
- **12 个确定性资源点**：
  - 浮石露头 `stone_outcrop` (6)：`(4,4)`, `(11,4)`, `(4,11)`, `(11,11)`, `(2,7)`, `(13,8)`
  - 露泉节点 `dew_spring` (6)：`(5,7)`, `(10,8)`, `(7,4)`, `(8,11)`, `(3,9)`, `(12,6)`

### 2.2 分步通关战术路线（Clear Sky -> Dust Storm -> Eco-Dome 100% Victory）

1. **第 1 周期晴空（`20s`）：基础采掘与集露供水**
   - 保持采集模式（`Escape`），使用鼠标点击近处 `stone_outcrop` 如 `(4,4)` 与 `dew_spring` 如 `(5,7)`，确认每次点击分别带来 `+14` 浮石与 `+14` 净水。
   - 按 `1` 选中集露水塔（`25` 浮石），放置于露泉 `(5,7)` 或其正交邻格（如 `(6,7)`），获得 `+4.8 净水/s` 露泉加成，轻松覆盖中枢晴空 `-1.2/s` 与沙暴 `-2.4/s` 耗水。
   - 此时消耗 `2` 点电力，恰好用尽核心基础 `+2` 供电（`powerDeficit === false`）。

2. **电力缺口体验与风力涡轮平衡**
   - 按 `4` 在内圈建造首座生态净化节点（`45` 浮石 / `25` 净水，耗电 `3`），此时 `powerDemand = 5 > powerSupply = 2`，触发 `powerDeficit === true`：集露水塔与生态净化节点效率均精确减半（`-50%`，穹顶充能由 `+2.4%/s` 降至 `+1.2%/s`）。
   - 按 `2` 建造风力涡轮（`30` 浮石 / `10` 净水，晴空供电 `+5`、沙暴高风期 `+7`），立即恢复 `powerSupply = 7 >= powerDemand = 5`，解除缺电状态并使建筑回归 `1.0×` 满效率。

3. **护风屏障墙布防（精确 `60%` 沙暴减伤）**
   - 在第 1 次沙暴来临前，按 `3` 建造护风屏障墙（`20` 浮石，`220 HP`），放置在紧邻中央核心与建筑集群的格点（如 `(6,8)` 与 `(9,7)`）。
   - 确认半径 `3.0` 格内的中央生态中枢（`coreShielded === true`）与周围水塔、涡轮、净化节点均进入受护状态（`shielded: true`），沙暴侵蚀伤害降低 `60%`（仅承受 `×0.40`）。

4. **三周期晴空 <-> 沙暴生存、维修与动态拆除重构**
   - **第 1 周期沙暴（`22s`）**：天空切换为琥珀尘暴与强风粒子，无遮挡目标承受 `8 HP/s` 侵蚀，受护目标仅承受 `3.2 HP/s`；净水消耗升至 `2.4/s`，风力涡轮发电升至 `+7`。
   - **第 2 周期（晴空 `20s` -> 沙暴 `22s`）**：沙暴侵蚀升至 `10 HP/s`（受护 `4.0 HP/s`）。在晴空间隙点击受损护风墙或取消选中后按 `F`（消耗 `10` 浮石 + `5` 净水）为建筑恢复 `+60 HP` 或为中央中枢恢复 `+80 HP`。若需腾出内圈黄金格点或回收浮石，可选中闲置建筑按 `X` 拆除并回收 `50%` 成本。
   - **第 3 周期（晴空 `20s` -> 沙暴 `22s`）**：沙暴侵蚀达到峰值 `12 HP/s`（受护 `4.8 HP/s`）。补足第 2 座生态净化节点并维持风电盈余，保障沙暴期间净水储备大于 `0` 且中枢耐久健康。

5. **达成生态穹顶 100% 胜利（`phase = 'victory'`）**
   - 持续运行生态净化节点将 `domeProgress` 充能至 `100%`。
   - 当满足 `domeProgress >= 100` 且处于第 3 周期或已度过 3 轮沙暴（`cycle >= 3 || stormsSurvived >= 3`）时，系统立即切换至 `phase = 'victory'`，弹出绿洲复兴胜利界面。

### 2.3 失败路径与全局重置验证（Defeat & Restart Paths）

- **失败路径 A — 中枢失守 (`defeatReason = 'core_collapsed'`)**：不建造护风屏障墙且不维修中央生态中枢，放任多轮沙暴侵蚀使 `coreHp` 降至 `<= 0`，立即进入 `phase = 'defeat'`。
- **失败路径 B — 净水枯竭 (`defeatReason = 'water_depleted'`)**：不建造集露水塔且不手动采水，待 `resources.water` 归零后连续维持 `6.0` 秒（`waterDepletedSec >= 6.0`），立即进入 `phase = 'defeat'`。
- **全局重置验证 (`R` 键 / HUD 重开按钮)**：在游玩中、胜利或失败任意界面触发重置，验证 `phase = 'playing'`, `cycle = 1`, `weather = 'clear'`, `coreHp = 400`, `domeProgress = 0`, `stormsSurvived = 0`, `structureCount = 0`, `resources = { stone: 140, water: 100 }` 全部恢复初始默认值。

---

## 三、评分规则与二元 Rubric 对照（Scoring Rules & REQ-01..REQ-12 Binary Rubric Matrix）

### 3.1 评分规则（Binary Yes/No Acceptance Rules）

1. **严格二元判定**：共设 12 项独立验收门禁（`G01..G12`），与需求编号 `REQ-01..REQ-12` 呈严格 1 对 1 映射；每项仅允许 **Yes (PASS)** 或 **No (FAIL)**，不允许部分给分或人工豁免。
2. **双层交叉证据**：
   - `T01..T09` 由 `04_verification/test_core.mjs` 在 Node 22 ESM 环境下直接驱动 `dist-core` 60Hz `OasisSim` 进行确定性断言，产物落盘 `04_verification/core_report.json`。
   - `G01..G12` 由 `04_verification/test_e2e.mjs` 通过 **零外部依赖 Node 22 无头 Chromium SwiftShader WebGL2 CDP E2E** 在真实浏览器视口（`1280×720`）中执行键鼠与 CDP 像素级验收，产物落盘 `04_verification/e2e_report.json`。
3. **总通关门槛**：必须实现 **12 / 12 PASS**（`rubric.json` 全部门禁为 Yes），且浏览器控制台报错、未捕获页面异常、网络失败请求、外部域名请求计数均为 `0`。

### 3.2 `REQ-01..REQ-12` 1 对 1 二元 Rubric 对照矩阵

| 需求 ID | E2E 门禁 ID | 核心单测 ID | 验收范围 | 二元 Yes/No 通过判据（12/12 PASS 强制要求） |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-01` | `G01` | `N/A`（浏览器专属） | 3D WebGL2 渲染与零错误 | Three.js v0.170 在 `1280×720` 无头 Chromium SwiftShader WebGL2 渲染非空白画面（`stdLum >= 12.0`），且控制台/页面/网络/外部请求错误数均为 `0`。 |
| `REQ-02` | `G02` | `N/A`（浏览器专属） | 3D Raycaster 悬停与相机控制 | 悬停合法/非法格点时正确更新 `hoveredTile` 并显示绿/红预览；`WASD` 平移、`Q/E` 偏航旋转、滚轮缩放均产生确定性相机参数变化。 |
| `REQ-03` | `G03` | `T01` | 手动采集与水塔产水 | 采集模式（`Escape`）点击 `stone_outcrop` / `dew_spring` 精确获得 `+14` 浮石 / `+14` 净水；`dew_tower` 被动产水符合 `+3.6/s`（邻接露泉 `+4.8/s`）。 |
| `REQ-04` | `G04` | `T02` | 四类建筑建造与拆除返还 | `dew_tower`、`wind_turbine`、`windbreak_wall`、`eco_purifier` 均可正常扣费占位建造；选中拆除（`X`）释放格点并精确返还 `50%` 成本。 |
| `REQ-05` | `G05` | `T03` | 风电短缺惩罚与涡轮恢复 | `powerSupply < powerDemand`（`powerDeficit === true`）使 `dew_tower` 与 `eco_purifier` 效率精确减半（`-50%`）；增建 `wind_turbine` 后恢复 `1.0×` 效率。 |
| `REQ-06` | `G06` | `T04` | 三周期晴空/沙暴切换与侵蚀 | 晴空（`20s`）<-> 沙暴（`22s`）按三周期切换，沙暴引发可量化画布视觉/光照变化，并对无遮挡目标施加周期递增（`8 / 10 / 12 HP/s`）耐久损耗。 |
| `REQ-07` | `G07` | `T05` | 护风屏障墙 60% 减伤 | 完好 `windbreak_wall` 保护半径 `3.0` 格内建筑与中央核心，使沙暴耐久侵蚀精确降低 `60%`（仅承受 `×0.40`：`3.2 / 4.0 / 4.8 HP/s`）。 |
| `REQ-08` | `G08` | `T06` | 维修机制（`F` 键 / HUD） | 维修扣除 `{ stone: 10, water: 5 }`，为受损选中建筑恢复 `+60 HP` 或为受损中央核心恢复 `+80 HP`（不超过 `maxHp`）。 |
| `REQ-09` | `G09` | `T07` | 生态穹顶 100% 胜利判定 | 满足 `domeProgress >= 100` 且到达第 3 周期（`cycle >= 3 || stormsSurvived >= 3`）时，`phase` 确定性切换至 `'victory'`。 |
| `REQ-10` | `G10` | `T08` | 双重失败条件判定 | `coreHp <= 0`（`core_collapsed`）或净水归零连续达 `6.0s`（`waterDepletedSec >= 6.0`，`water_depleted`）时，`phase` 确定性切换至 `'defeat'`。 |
| `REQ-11` | `G11` | `T09` | 全局洁净重置（`R` 键 / HUD） | 触发重置后所有状态完整复原至第 1 周期晴空初始值（`coreHp=400`, `domeProgress=0`, `structureCount=0`, `resources={stone:140, water:100}`）。 |
| `REQ-12` | `G12` | `N/A`（浏览器专属） | Web Audio 静音切换零异常 | 按下 `M` 键或点击 HUD 静音按钮干净翻转 `muted` 布尔值，在无头 Chromium 环境下零音频异常且零外部音频请求。 |
