# 发布与市场收录清单

这份清单只准备本地材料，**不会**创建远程仓库、提交代码、发布 npm 包或提交市场 PR。以下需要账号或涉及公开动作的命令，留给你确认后执行。

- 包名：`dsh-git-card@1.0.1`（非 scoped 公开包）
- 计划仓库：`https://github.com/luzhenxing/dsh-git-card`
- 市场分类：`git`
- 市场列表仓库：`awesome-dsh-plugin/awesome-dsh-plugin`（dsh-market 的插件目录来源）

> 截至 2026-12-23，官方 npm registry 对 `dsh-git-card` 返回 404，GitHub 对 `luzhenxing/dsh-git-card` 返回 404；即当前查询不到同名公开包或仓库。名字只有在 `npm publish` / 创建仓库后才真正占用。

## 1. 本地已准备好的材料

| 文件 | 用途 |
| --- | --- |
| `README.md` / `README.en.md` | 中英文说明、安装方式、读取范围和验证边界 |
| `LICENSE` | MIT 许可证 |
| `assets/icon-180.png`、`assets/icon-1024.png` | 市场卡片图标与源图；市场使用 180px 版本 |
| `assets/preview.svg`、`docs/DETAIL.md`、`docs/DETAIL.zh.md` | 详情页无字矢量预览图及其中英文引用 |
| `assets/screenshots/status-popover.png`、`assets/screenshots/composer-badge.png` | 真实运行界面的状态区截图（不包含对话正文） |
| `screenshots.json` | 声明两张截图，路径相对插件根目录且不越界 |
| `market/luzhenxing__dsh-git-card.yml` | 待复制到市场列表仓库的单文件投稿条目，含图标地址，不含注释或 npm 字段 |

提交市场 PR 时**只新增** `data/plugins/luzhenxing__dsh-git-card.yml` 这一个文件，不要修改市场仓库生成的 README 或旧 `data/screenshots.json`。

## 2. 本地终检

在 `D:\code\plugins\dsh-git-card` 执行：

```powershell
npm test
npm pack --dry-run
```

确认测试全部通过、`npm pack --dry-run` 的文件表包含 `client.js`、`index.js`、`git-core.js`、`cordis.patch.yml`、`locale/`、`docs/`、`assets/preview.svg`、`assets/screenshots/`、`assets/icon-180.png`、`screenshots.json`、两份 README 和 LICENSE，同时不包含 `.tmp`、`.git`、`market/` 或 `node_modules`。

## 3. 创建公开 GitHub 仓库并推送

先在浏览器或 `gh auth login` 中**由你本人**完成 GitHub 登录。不要将令牌贴到对话或命令参数里。

```powershell
cd D:\code\plugins\dsh-git-card

# 当前目录还不是 Git 仓库，需要先初始化；确认要发布的文件后再提交
git init -b master
git status --short
git add .
git commit -m "feat: initial public release v1.0.1"

# 创建公开仓库并推送（或者用 GitHub 网页创建空仓库后 git remote add origin ...）
gh repo create luzhenxing/dsh-git-card --public --source . --remote origin --push
gh repo edit luzhenxing/dsh-git-card --add-topic dsh-plugin --add-topic dsh --add-topic deepseek-harness --add-topic git --add-topic git-status
```

`package.json` 的 `homepage`、`repository.url`、`bugs.url` 已按计划仓库地址填写，创建仓库后这些链接即可访问。`repository.url` 采用 npm 规范的 `git+https://...git` 形式，仍指向同一个 GitHub 仓库。

**时间要求：** 市场 CI 要求目标仓库创建满 1 天。如果今天刚创建，先等满 24 小时再提市场 PR；这期间可以先发布 npm 并确认安装。

## 4. 发布到 npm

先确认本机 npm 登录和 registry。发布到公共 npm 时使用官方 registry，避免误发到镜像：

```powershell
npm config get registry
# 期望：https://registry.npmjs.org/

npm login
npm whoami
npm publish --registry=https://registry.npmjs.org
```

首次发布新包名时，`npm publish` 打印 `+ dsh-git-card@1.0.1` 并不一定代表现在能安装：npm 可能暂时只留下 `0.0.0-stage` 占位，或 tarball 还要几分钟才可下载。**以 registry 产物为准：**

```powershell
$pkg = Invoke-RestMethod 'https://registry.npmjs.org/dsh-git-card'
$pkg.'dist-tags'.latest
$pkg.versions.'1.0.1'.dist.tarball

# 确认 tarball 实际可下载
Invoke-WebRequest $pkg.versions.'1.0.1'.dist.tarball -OutFile '.tmp\registry-dsh-git-card-1.0.1.tgz'
```

验收标准：`dist-tags.latest` 是 `1.0.1`，且 `dist.tarball` 的下载请求成功。如果仍是 `0.0.0-stage` 或 tarball 返回 Not found，先等待几分钟并重新查询；仍异常时按当时 npm 的提示处理，不要仅凭发布命令的成功输出判断已可安装。

刚发布 24 小时内的版本可能被 DSH 后端的 pnpm 解析策略跳过，立即试用要显式指定版本：

```powershell
dsh plugin --profile dsh-git-card-check add dsh-git-card@1.0.1
```

也可以在 DSH 插件管理器中安装该 npm 包，按 `F5` 重新加载，然后打开一个 Git 仓库会话确认徽章、侧栏、详情弹层和刷新正常。若本机使用 npm 镜像，镜像可能比官方 registry 晚几分钟到几小时，必要时等镜像同步后再试。

## 5. 等待仓库满 1 天后提交市场收录

前置条件：仓库公开、包含真实可运行代码、创建已满 1 天、有 `dsh-plugin` topic、根目录 `package.json` 含 `dsh.bundle`、npm 包 `latest` 为 `1.0.1` 且 tarball 可下载。以上均满足后再操作。

先 fork 列表仓库并准备分支（也可以全程用 GitHub 网页完成）：

```powershell
cd D:\code\plugins
gh repo fork awesome-dsh-plugin/awesome-dsh-plugin --clone
cd awesome-dsh-plugin
git switch -c add-dsh-git-card

New-Item -ItemType Directory -Force data/plugins | Out-Null
Copy-Item ..\dsh-git-card\market\luzhenxing__dsh-git-card.yml data/plugins/luzhenxing__dsh-git-card.yml
git status --short
git add data/plugins/luzhenxing__dsh-git-card.yml
git commit -m "Add dsh-git-card"
git push -u origin add-dsh-git-card
gh pr create --repo awesome-dsh-plugin/awesome-dsh-plugin --title "Add dsh-git-card" --body "Adds dsh-git-card, a Git status plugin for DSH conversations."
```

投稿文件内容如下（`market/luzhenxing__dsh-git-card.yml` 已保存同一份）：

```yaml
url: https://github.com/luzhenxing/dsh-git-card
name: luzhenxing/dsh-git-card
category: git
description:
  en: Shows the session repository's Git branch, working-tree changes, upstream state, recent commits and stashes in DSH conversations and the session list.
  zh: 在 DSH 对话界面和会话列表中显示当前会话仓库的 Git 分支、工作区改动、上游同步状态、最近提交和 Stash。
icon: https://raw.githubusercontent.com/luzhenxing/dsh-git-card/master/assets/icon-180.png
```

注意事项：

- 文件名必须与 `url` 匹配：`luzhenxing__dsh-git-card.yml`。
- `screenshots.json` 留在插件仓库根目录，无需向市场仓库添加截图配置。
- `icon` 指向 `master` 分支的 GitHub raw 地址（与上面的 `git init -b master` 一致）；推送后打开该 URL 确认返回 200 且为 180×180 PNG。
- 不需要在 YAML 中填写 npm 包名，市场会从 npm metadata 的 `repository` 关联下载量。
- 审核由维护者阅读源码与描述；描述只写实际功能，不写“最好用”等营销词。
- 市场 PR 合并后，dsh-market 展示数据会在后续构建中更新；市场收录不代表做过安全审计。

## 6. 之后发新版本

1. 更新 `package.json` 版本（例如 `1.0.2`），必要时更新 README/文案。
2. `npm test`、`npm pack --dry-run`，然后 `npm publish --registry=https://registry.npmjs.org`。
3. 确认 `https://registry.npmjs.org/dsh-git-card` 的 `dist-tags.latest` 和新 tarball 可下载。
4. 市场条目无需改动；它是按仓库和 npm 包自动关联的。若仓库默认分支不叫 `master`，投稿前需同步调整图标 URL 的分支名。

## 参考

- 收录规则与字段说明：`https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md`
- DSH 插件详情/预览图规范：本机 DSH 内置的 `references/plugin-details.md` 与 `references/artwork.md`
