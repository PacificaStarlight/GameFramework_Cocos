# Plugin（只读）

第三方 SDK、平台库、生成代码放这里。

规则：

1. 不修改、不重构、不删除本目录内容；升级时整目录替换。
2. 本目录不认识框架；只允许 `Game/` 的适配器 import 它。
3. 跨层 import 指向 `Plugin/index.ts`（若第三方库没有 barrel，适配器可直达库入口文件）。
4. `GameFramework/Framework/` 永远不 import 本目录。

包装类放 `Game/Platform/` 或 `Game/Adapter/`，不要写在本目录；对应的平台适配由 `Framework` 的通用接口（如 `FileSystemAdapter`）承接。
