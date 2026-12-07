# Download（占位）

本目录暂时不实现下载器。

原因：当前项目没有远程资源热更新需求，Cocos `assetManager` 的 Bundle 已负责资源加载；再包一层下载器只会增加没有调用方的代码。

以后需要热更新时再补：

- 下载任务队列、断点续传、校验（hash/version）。
- 失败重试与进度事件。
- 与 `ResourceManager` 的 bundle 释放策略联动。

在补全之前，业务不要 import 本目录。
