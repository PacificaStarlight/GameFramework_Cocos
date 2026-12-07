# GameFramework（Cocos Creator 3.8.8）

Cocos 版模块化游戏框架，设计对齐 Unity GameFramework：模块注册与依赖排序、事件、对象池、流程、资源、场景、实体、UI、音频、配置/数据表/数据节点、本地化、设置、文件适配。

网络相关（`Network`/`Download`/`WebRequest`）只有占位说明，没有实现。

## 目录与边界

```text
assets/Scripts/GameFramework/
├─ Framework/                  # 通用能力，禁止 import Game / Plugin
│  ├─ Core/                    # GameFramework、模块基类、Log、错误、生命周期
│  ├─ Event/                   # 事件中心
│  ├─ Pool/                    # ReferencePool、ObjectPool、NodePoolAdapter
│  ├─ Fsm/                     # 通用状态机
│  ├─ Procedure/               # 流程管理（组合 Fsm）
│  ├─ Resource/                # Bundle、资源句柄、引用计数、资源组
│  ├─ Scene/                   # 场景加载/切换
│  ├─ Entity/                  # 实体基类、分组、节点池
│  ├─ UI/                      # 界面基类、层级、打开/关闭
│  ├─ Audio/                   # 音乐、音效、音量
│  ├─ Config/                  # 键值 JSON 配置
│  ├─ DataTable/               # 结构化数据表
│  ├─ DataNode/                # 运行时树形数据
│  ├─ Localization/            # 多语言文本
│  ├─ Setting/                 # 本地设置持久化
│  ├─ FileSystem/              # 文件访问适配
│  ├─ Download/                # 占位
│  ├─ WebRequest/              # 占位
│  └─ Network/                 # 留空
└─ Game/                       # 业务装配层
   ├─ Procedure/               # Launch → Preload → Main（失败 → Error）
   ├─ UI/                      # MainView
   ├─ Entity/                  # DemoEntity
   ├─ DataTable/               # DemoRow
   └─ GameEntry.ts             # 场景入口组件
```

约束：

- `Framework` 不知道任何具体游戏内容；游戏流程、界面、实体、配置放在 `Game`。
- `assets/Scripts/Plugin/` 只读；只有 `Game` 可以 import 它，`Framework` 不允许。
- 这些规则由 `npm run check` 检查。

## 启动链路

`assets/Scene/MainScene.scene` 只挂一个 `GameEntry`（`Canvas` 下）。`onLoad` 依次：

1. 注册模块：`EventManager`、`SettingManager`、`FileSystemManager`、`DataNodeManager`、`ResourceManager`、`ConfigManager`、`DataTableManager`、`LocalizationManager`、`SceneManager`、`AudioManager`、`EntityManager`、`UIManager`、`ProcedureManager`。
2. `GameFramework.initialize()`：按 `dependencies` 做拓扑排序，同层按 `priority`、再按注册顺序初始化。缺依赖、循环依赖、重复模块都会抛 `FrameworkError`。
3. 创建 `EntityRoot`、`AudioRoot`、`UIRoot`，注册 UI 层级 `Background/Normal/Popup/Top`。
4. 注册业务内容（`DemoEntity`），启动 `ProcedureLaunch`。
5. `update` 逐模块调用；任一模块抛错只记录日志，不阻断其他模块。
6. `onDestroy` 按初始化逆序 `shutdown`。

重复挂载第二个 `GameEntry` 会记录错误并销毁自身。

`Launch` 同步切到 `Preload`；`Preload` 加载配置、中英文字典、演示数据表后切到 `Main`；加载失败则切到 `Error` 显示错误提示。`Main` 打开 `MainView` 并播放 BGM。

## 模块约定

```ts
import { GameFrameworkModule } from '../Core/GameFrameworkModule';

export class FooManager extends GameFrameworkModule {
    readonly id = 'FooManager';
    readonly dependencies = ['EventManager'];

    initialize(): void {}
    update(dt: number, realDt: number): void {}
    shutdown(): void {}
}
```

在 `GameEntry.registerModules()` 里 `register(new FooManager())`（必须在 `initialize` 之前），之后用：

```ts
const foo = GameFramework.instance.getModule<FooManager>('FooManager');
// 也支持按类型：getModule(FooManager)
```

`priority` 越小越先初始化；`dependencies` 只表达初始化顺序，业务调用仍需自己拿模块。`initialize` 失败时，已初始化的模块（包括失败的那个）会逆序回滚。

## 模块速查

| 模块 | 主要 API | 要点 |
|---|---|---|
| `EventManager` | `on/once/off/emit`、`setEventOptions` | 事件 ID 为字符串；`Owner` 可统一退订；派发用快照；监听异常隔离；派发后调用 `args.clear()` |
| `ReferencePool` | `acquire/release/clearAll` | 类型级复用；释放前调用 `clear()` |
| `ObjectPool<T>` | `get/put/clear` | 支持 `create/reset/destroy/maxSize` |
| `NodePoolAdapter` | `get/put/clear` | 基于 `NodePool`；归还时停止动画、移除父节点、隐藏、重置变换 |
| `Fsm` / `ProcedureManager` | `addProcedure/startProcedure/changeProcedure` | 同步切换；在 `onEnter/onLeave` 内再次切换会排队；流程变化派发 `Procedure.Changed` |
| `ResourceManager` | `loadBundle/loadAsset/loadJson/preload/releaseGroup/releaseBundle` | Promise；同资源合并底层请求；每个句柄独立引用；取消/超时只是逻辑取消；`releaseBundle` 拒绝仍有活资源的包 |
| `SceneManager` | `preloadScene/loadScene` | 主包走 `director`，子包走 `Bundle`；支持持久根节点 |
| `EntityManager` | `setRoot/addEntityInfo/showEntity/hideEntity/destroyEntity/getShownEntities/getShownEntitiesByType/getShownEntitiesByGroup` | prefab 根节点；按分组复用节点池；`hideEntity`/`destroyEntity` 都会回收节点回池；初始化失败销毁实例；实体自己重置状态 |
| `UIManager` | `setRoot/addLayer/openView/closeView/closeAll` | prefab 根节点；每层每种界面同时只有一个；并发打开合并；`blockInput/safeArea` 按开关复用；关闭后自动释放 `Owner` |
| `AudioManager` | `playMusic/stopMusic/playEffect/stopAllEffects/setMusicVolume/setEffectVolume/unlock` | BGM 单实例；4 路音效通道，超出的循环复用；浏览器首次触摸自动解锁 |
| `ConfigManager` | `load/has/get/remove/clear` | JSON 配置，按名称缓存 |
| `DataTableManager` | `load/has/get/remove/clear` | JSON 数组 → 带主键校验的 `DataTable` |
| `DataNodeManager` | `getNode/getOrAddNode/setData/getData/removeNode` | `a/b/c` 路径树 |
| `LocalizationManager` | `loadDictionary/setLanguage/getString` | `{0}` 参数替换；先按完整语言标签（如 `zh-tw`）再按基础语言回退；最后回退语言；仍缺失抛错 |
| `SettingManager` | `set/get` 各类型、`remove/clear` | `sys.localStorage`，统一前缀 |
| `FileSystemManager` | `readText/writeText/exists/remove` | 默认 `LocalStorageFileSystem`，适配器可替换 |

## 常用写法

资源句柄用完必须释放：

```ts
const handle = await resources.loadAsset<Prefab>({ path: 'ui/MainView', type: Prefab });
const prefab = handle.asset;
// ...
handle.release();
```

事件用 `Owner` 收口：

```ts
const owner = new Owner();
events.on(ProcedureEvent.Changed, (args) => { /* ... */ }, owner);
// 界面/实体关闭时
owner.dispose();
```

界面自己收口清理：

```ts
export class MainView extends UIView {
    onOpen(): void {
        this.owner.add(() => { /* 移除监听、事件、定时器等 */ });
    }
}
```

`openView` 前会创建 `Owner`，`onClose` 后（以及 `onOpen` 抛错时）自动 `dispose`；预制的节点/事件监听可以直接挂到 `this.owner`，不需要记得在 `onClose` 里逐个撤销。

打开/关闭界面：

```ts
const view = await ui.openView(MainView, { path: 'ui/MainView' }, {
    layer: 'Normal',
    userData: { title: 'Demo' },
});
ui.closeView(view);
```

生成/回收实体：

```ts
const entity = await entities.showEntity<DemoEntity>('DemoEntity', { x: 0, y: 0 });
entities.hideEntity(entity);
```

UI/实体 prefab 的根节点要有 `UITransform`；业务组件由管理器在运行时 `addComponent`，prefab 里有没有都可以。

## 新增内容

1. **模块**：新建 `Framework/<领域>/<Name>Manager.ts`，按上面的模块约定注册到 `GameEntry`。
2. **流程**：`Game/Procedure/` 新建 `ProcedureXxx extends ProcedureBase`，实现 `onEnter/onLeave`；异步工作放在 `onEnter` 内并自行用 `active` 标记丢弃迟到结果；在 `GameEntry.startProcedures()` 注册并切换。
3. **界面**：`Game/UI/` 新建 `XxxView extends UIView`；prefab 放 `assets/resources/ui/`；通过 `UIManager.openView` 打开。
4. **实体**：`Game/Entity/` 新建 `XxxEntity extends Entity`；prefab 放 `assets/resources/entity/`；在 `EntityManager.addEntityInfo` 注册。
5. **配置/数据表**：JSON 放 `assets/resources/data/`；数据表行定义放 `Game/DataTable/`，用工厂校验字段。

## 已知边界

- 资源取消/超时不会真正中断 Cocos 的底层加载，迟到结果由调用方丢弃；`shutdown` 后到达的回调会被 epoch 丢弃，不会回写已清理的状态。
- `preload` 只把资源放进 Bundle 缓存，不产生句柄；`releaseBundle` 要求该包没有活句柄或进行中的加载。
- 同一个界面类型在同一层只允许一个实例；同一时刻并发打开会复用同一个 Promise。
- `MainView` 的节点会被池化，因此界面自己负责在 `onOpen` 里按需刷新状态；`onClose`/打开失败后 `Owner` 自动释放。
- `EntityManager.hideEntity`/`destroyEntity` 都会回收节点回池，不是“仅隐藏”；需要临时隐藏可直接设置 `entity.node.active`，或后续补 `setVisible`。
- 演示按单场景；`SceneManager` 支持子包场景，但替换当前场景会销毁当前场景里的 `GameEntry`；需要跨场景时把入口节点设为持久根节点。
- `AudioManager` 只有 BGM/音效与音量，没有淡入淡出和静音持久化；音效最多 4 路同时播放，第 5 路复用最早的通道。
- `LocalizationManager` 在调用 `getString` 时读取当前语言，没有语言切换事件；完整标签会先匹配自身再匹配基础语言。
- `SettingManager` 没有版本号；`FileSystemManager` 默认只提供 `localStorage` 适配。
- `Download`/`WebRequest`/`Network` 没有实现；删除占位目录不影响其他模块。

## 验证

```powershell
npm run check       # Framework/Game 边界与 require 检查
npm test            # Node 纯逻辑测试（事件、池、模块排序/回滚、FSM、流程、DataTable、DataNode、语言标签）
npm run typecheck   # 使用 Cocos 自带 tsc 做 strict 类型检查
```

`typecheck` 里的 tsc 路径指向本机 Cocos 3.8.8 安装目录；换机器时改 `package.json` 中的路径，或直接用编辑器的 TypeScript 服务。资源、UI、音频、场景等运行时行为需要 Cocos 预览里手工验收。
