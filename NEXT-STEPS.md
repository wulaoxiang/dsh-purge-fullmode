# 待办：npm 首次发布待批准

> 记录时间：2026-12-03 04:0x（本地）
> 状态：**已暂存，等 npm 自动审核结束后点一次 Approve 即上线**

## 当前确切状态

```
包名:     dsh-purge-fullmode
版本:     1.0.2
阶段:     Staged（暂存区）
Stage ID: 98080777-2254-4f4b-8262-296e0cd59d43
SHASUM:   672a2e8febfa7dfd5342f4e3ff83cee4b9784ae4
registry: latest 仍是 0.0.0-stage（未进正式库）
```

## 继续操作的位置

```
https://www.npmjs.com/settings/wulaoxiang/staged-packages
```

页面里那条 `dsh-purge-fullmode 1.0.2` 的 **Approve** 按钮：

- 现在显示黄条 `Validating — Automated review hasn't finished`
- 变绿后点一下 → 包进入正式 registry → `npm i dsh-purge-fullmode` 可用

## 为什么会卡住（供以后参考）

npm 2026 新策略：

1. **Granular token 不能直接 publish 新包**，只能进暂存区
   - 报错：`E_STAGE_REQUIRED — this token can only publish to a staging area`
2. 首次发布必须 `npm stage publish`（需要 **npm ≥ 11**，本机是 10.9.7，
   用 `npx --yes npm@11 stage publish` 绕过）
3. 暂存后要 **审批**；审批按钮在自动审核完成前是禁用的
4. CLI 审批会 404（`npm stage approve <uuid>` 需要更高权限的 token）
5. npm 页面现在**只提供 Granular token**，没有 Classic Automation 入口了

## 已完成、无需再动

| 项 | 状态 |
|---|---|
| GitHub 仓库 | https://github.com/wulaoxiang/dsh-purge-fullmode |
| Release | v1.0.0 / v1.0.1 / **v1.0.2**（BOM 修复版） |
| 市场索引 | https://wulaoxiang.github.io/dsh-purge-fullmode/index.json |
| GitHub Pages | 已构建（branches: main, path: /） |
| DSH 内索引源 | 已添加，卡片正常显示 |
| 本地运行 | `dsh-purge-fullmode@1.0.2`，破甲 ON + 满血，双胶囊正常 |

## 可用的安装命令（不依赖 npm）

```bash
dsh plugin --profile desktop add https://github.com/wulaoxiang/dsh-purge-fullmode/releases/download/v1.0.2/dsh-purge-fullmode-1.0.2.tgz
```

## 环境备忘

- 访问 GitHub / npm 需要代理：`$env:HTTPS_PROXY="http://127.0.0.1:7897"`（Clash Verge）
- gh CLI：`C:\Users\NewAdmin\Documents\个人成长\tools\gh\bin\gh.exe`（已登录 wulaoxiang）
- npm token（Granular，仅暂存用）已写入 `~/.npmrc`，用完可到 npm 页面删除
- git 已配：`http.https://github.com.proxy = http://127.0.0.1:7897`

## 今天踩过的坑（下次别再踩）

| 坑 | 症状 | 修法 |
|---|---|---|
| `cordis.patch.yml` 带 UTF-8 BOM | 插件不加载、接口 404、胶囊消失 | 文件必须无 BOM（PowerShell 5.1 的 `Set-Content -Encoding utf8` 会写 BOM） |
| `package.json` 带 BOM | `JSON.parse` 直接抛错 | 同上 |
| 重启 DSH 打断工具调用 | 显示「任务已停止」 | 用 detached 脚本延迟重启，不要在同一次调用里 kill |
| winget 装 gh | `0x80072efd` | 直连 GitHub 下载 zip 解包 |
