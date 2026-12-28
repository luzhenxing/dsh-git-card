# dsh-git-card

在 DeepSeek Harness（DSH）的对话窗口里，随手查看当前工作区仓库的 Git 状态，面向当前 DSH 的 Web 客户端和 Cordis 插件接口。

[English](./README.en.md) · [MIT License](./LICENSE)

![dsh-git-card 预览：分支图标与状态卡片](./assets/preview.svg)

## 能做什么

- **对话输入框徽章**：在输入栏左侧显示当前分支和未提交更改数，遇到冲突、进行中的操作等状态时给出提示。会话工作区不在 Git 仓库里时不显示。
- **会话列表状态**：在侧边栏对应会话行同步显示 Git 状态，浏览多个会话时也能一眼看到哪个仓库有改动。
- **Git 状态详情弹层**：悬停徽章或侧栏状态即可展开并移入查看；点击可固定，`Esc` 关闭。弹层内容包括：
  - 仓库名、当前分支、上游分支以及已同步 / 领先 / 落后 / 上游已删除状态；
  - 正在进行的 merge、rebase、cherry-pick、revert、am 或 bisect；
  - 已暂存、未暂存、未跟踪、冲突四类改动数量及文件列表；
  - 最近 8 条提交和最近 5 条 Stash；
  - 最后更新时间与手动刷新按钮，打开期间会自动刷新。
- **边界情况**：支持 detached HEAD、尚无提交的新分支和 linked worktree；每个文件分区最多展示 80 项，超出时在界面标注。
- **中英文界面**与「减少动态效果」偏好适配；主徽章、侧栏和详情弹层都会随页面聚焦或定时刷新，隐藏页面时暂停轮询。

![DSH 对话界面：输入框中的 Git 状态徽章与展开的 Git 状态详情弹层](assets/screenshots/session-overview.png)

> 截图来自实际运行的 DSH 对话界面：下方输入框中的徽章显示当前分支和改动数，上方为展开的详情弹层；示例仓库为 `town`。

## 安装

当前版本面向 **DSH `^0.4.0-rc.1`**，插件清单已在 `engines.dsh` 中声明兼容范围。没有第三方运行时依赖，只需要本机 `PATH` 中可用的 `git`。

### 从 npm 安装

在 DSH 的插件管理器中安装 `dsh-git-card`，或使用 DSH CLI：

```powershell
dsh plugin add dsh-git-card
```

如果刚发布、目录尚未刷新，可以显式指定版本：

```powershell
dsh plugin add dsh-git-card@1.0.3
```

安装并启用后，如果桌面端界面没有立即更新，按 `F5` 重新加载页面。打开一个位于 Git 仓库内的工作区会话，输入框左侧和侧边栏会话行应出现状态徽章。

### 从源码试用

本仓库本身就是一个 DSH bundle，入口在 `package.json` 的 `dsh.bundle` 字段（指向 `cordis.patch.yml`）。克隆后：

```powershell
git clone https://github.com/luzhenxing/dsh-git-card.git
cd dsh-git-card
npm test
```

然后在 DSH 插件管理中将本目录作为本地 bundle 安装并启用，重新加载页面即可。

## 读取范围与隐私

- 插件根据当前会话的工作目录，调用本机 `git` 的**只读查询**获取状态与详情（`rev-parse`、`status`、`log`、`stash list`，以及读取 `.git` 中的操作状态标记）。不执行 `fetch`、`pull`、`push`、暂存、提交或任何工作区写入，也不发起外网请求或包含遥测。
- 上游「领先 / 落后」来自仓库已有的本地远端跟踪信息，**不会自动联网同步**。要更新远端状态，请先在终端执行 `git fetch`。
- 读取 Git 时禁用了可选锁和终端提示（`GIT_OPTIONAL_LOCKS=0`、`GIT_TERMINAL_PROMPT=0`），并清理会改写仓库指向的 `GIT_DIR` 等环境变量。
- 状态接口 `/git-status/api` 只允许 DSH 的本地所有者访问；访客或匿名请求会收到 `403`。接口只接受 `GET`，并校验会话标识。
- 插件只把 Git 元数据返回给当前 DSH 客户端，不读取或上传文件内容，不记录对话内容。

## 验证范围

- 服务层与接口测试使用临时真实 Git 仓库，覆盖分支、中文和空格路径、重命名、暂存 / 未暂存 / 未跟踪、合并冲突、Stash、detached HEAD、上游领先 / 落后、上游删除以及 linked worktree。
- 客户端测试覆盖四个插槽注册与清理、悬停移入不关闭、移出后快速移入取消关闭，以及弹层首帧定位。
- 界面在 DSH `0.3.0-rc.5` 桌面端（Windows、深色主题）实际加载验证：输入框徽章、会话列表、详情弹层、悬停与固定、`Esc` 关闭、手动刷新。公开 npm 版本 `1.0.1` 的压缩包也在隔离目录中安装验证：服务端入口可导入、状态解析通过、客户端语法检查通过；`1.0.2` 是同一功能代码的文档与截图更新版。`1.0.3` 更新 DSH `0.4.0-rc.1` 兼容声明并补充复测记录。
- 升级后在 DSH `0.4.0-rc.1` 桌面端（Windows、深色主题）复测：插件重新加载后四个客户端插槽均处于 active；输入框显示分支和改动数徽章，侧边栏会话行显示分支状态，详情弹层正常显示上游、暂存 / 未暂存 / 未跟踪 / 冲突计数、变更文件和最近提交；`npm test` 14 项通过。悬停与固定、`Esc` 关闭、手动刷新未在此版本逐一复测。
- 尚未逐一验证：浅色主题下的视觉细节、其他操作系统或其他 DSH 版本。如果未来 DSH 更改客户端插槽或 Web 路由接口，可能需要同步适配。

## 开发

```powershell
# 运行全部离线测试
npm test

# 查看将进入 npm 包的文件（不会真正发布）
npm pack --dry-run

# 创建本地 tarball 用于安装验证
npm pack
```

目录结构：

- `index.js`：服务端插件入口，注册 `/git-status/api`、解析会话目录并管理缓存。
- `git-core.js`：只读 Git 采集、porcelain v2 解析与安全限制。
- `client.js`：输入框徽章、侧栏状态和详情弹层。
- `cordis.patch.yml`、`package.json`：DSH bundle 清单与插件元数据。
- `locale/`：中英文界面文案与插件详情描述。
- `assets/`、`docs/`、`screenshots.json`：插件市场图标、预览图、详情图与截图配置。
- `test/git-status.test.mjs`：服务层、HTTP 路由与客户端回归测试。

## License

[MIT](./LICENSE) © 2026 LuZhenXing
