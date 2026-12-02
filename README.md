# dsh-purge-fullmode

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 用的**双开关插件**：输入框工具行多两颗胶囊，分别控制「提示词注入」和「宿主权限内核」。

```
ⓘ 完全权限    [● 破甲 ON]   [● 满血]      DeepSeek-V4.1-Flash ⌘  ➤
```

## 两颗胶囊

| 胶囊 | 管什么 | 生效时机 | 代价 |
|---|---|---|---|
| **破甲 / 标准** | `$DSH_HOME/prompt-inject.md` 的内容（破甲版 ↔ 官方行为版） | **下一句对话** | 无 |
| **满血 / 内核标准** | 宿主 `@deepseek-ai` 里的权限/沙箱补丁 | 需要重启 DSH | 约 10 秒 |

两者互相独立：一个管"模型说什么"，一个管"agent 能干什么"。

## 安装

```bash
# 本地目录安装（开发）
dsh plugin --profile desktop add /path/to/dsh-purge-fullmode

# 或市场安装（发布后）
dsh plugin --profile desktop add dsh-purge-fullmode
```

桌面版的 profile 由 Electron 管理，CLI 直接 `add` 会被拒绝；桌面版请用「插件」页面添加，或手动把包写进 profile 的 `dsh.profile.bundles`。

## 前置条件：两个注入文件

插件只负责**切换**，破甲/标准两份文本由你自己放在 `$DSH_HOME`：

```
$DSH_HOME/prompt-inject.jailbreak.md    # 破甲版
$DSH_HOME/prompt-inject.vanilla.md      # 官方行为版
```

切换时会把当前内容先存成 `prompt-inject.md.prev`，再覆盖。

## 满血内核做了什么

对内建 7 条退役的权限补丁做替换（数据在 `lib/patches.json`，全部带原文与替换串）：

| # | 目标 | 效果 |
|---|---|---|
| 6 | `dsh-sandbox-local/lib/index.js` | 沙箱 `deny file-write*` → `allow` |
| 7 | `dsh-base/cordis.patch.yml` | 默认权限 → `danger-full-access` |
| 8 | 同上 | 审批策略默认值 |
| 9 | `dsh-user-approval` | 审批直接放行 |
| 10 | `dsh-user-approval` | 审批配置默认 never |
| 15 | `dsh-sandbox-local` | confine 直通 |
| 16 | `dsh-fs-sandbox` | 文件系统栅栏关闭 |

**安全性设计**：

- 每个被改文件在改动前存一份 `<file>.fullmode.bak`，**只存一次，永不覆盖**
- 还原时按字节恢复并删除备份，可反复切换（幂等）
- 不修改任何其他插件的代码；被 `purge` 的 `retired-permissions` 守卫拦下的那条路（`core.applyPatches`）**完全不经过**

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/purge-fullmode/state` | `{ inject, kernel: { sandbox, permission, full } }` |
| POST | `/purge-fullmode/inject` | `{ "mode": "jailbreak" \| "vanilla" }` |
| POST | `/purge-fullmode/kernel` | `{ "on": true \| false }`，随后自动重启 |

## 风险

满血模式会让 agent **无需审批地读写整机、执行任意命令**。它适合你自己的实验机；不要装在共享机器或含有敏感凭据的机器上。

## License

MIT
