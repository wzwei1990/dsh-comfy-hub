# 路线图（暂停开发时的快照）

最后更新：**2026-11-23**，代码停在 `bb189fe`（`main`）。
状态：**按用户要求暂停开发**。之后按「需求程度」排期，不按功能数量堆。

---

## 一、已经做完的（均已推送）

| # | 能力 | 关键实现 | 测试位置 |
|---|---|---|---|
| 1 | fork 基座 | 基于 `dsh-comfyui-panel`（MIT）；Windows 可移植性修复（`joinFor`/`resolveFor`/`listenerPidWindows`） | `test/service-plan.mjs`、`test/host-smoke.mjs` |
| 2 | 改名 | 包 `dsh-comfy-hub`，显示「Comfy 工作台」 | — |
| 3 | 右栏布局 | `sidebarRightTabs.register` 声明 + `sidebar.right.pane.tab` 主体 + `.title`；`keepMounted` | 真机验收 |
| 4 | 头部按钮 | `conversation.session.header.utilities`（list 槽）+ `ctx.sidebarRight.openTab` | 真机验收 |
| 5 | 客户端 inject 修复 | 模块 `inject` 必须声明 `sidebarRight` / `sidebarRightTabs` | 启动验证 |
| 6 | 前端版本戳 | `VERIFIED_FRONTEND = 1.58.5`（ComfyUI 0.45.2 实测读/改/截图） | `test/service-plan.mjs`、`test/host-smoke.mjs` |
| 7 | 缺模型提示 | `weights.js`：用 `/object_info` 的 choices 比对每个文件选择器（不维护类名表）→ `comfyui_status.models` + state GET → 底栏 `缺 N 个模型`（独立 5s 轮询） | `test/weights.mjs`、`test/client-ops.mjs`、`test/host-smoke.mjs` |
| 8 | 资产库 | `assets.js`（含 `seed`/`noise_seed`）+ 底栏「资产 N」+ 缩略图栅格 + 全屏 lightbox（上一张/下一张/下载/删除，删除未配 output 目录时禁用并给原因） | `test/assets.mjs`、`test/client-ops.mjs`、`test/host-smoke.mjs` |

当前 host 工具 15 个：`comfyui_status` / `graph_read` / `edit` / `run` / `cancel` / `progress` / `screenshot` / `node_info` + `workflow_save|list|load|export|import|switch|close`。

---

## 二、待开发（按需求程度排序）

排序原则：**先补「怎么开始」和「AI 能不能看见产出」**（这两个缺了，其它功能都发挥不出来）；再补「跑的时候看得见」；最后才是「编辑便利」。

### 第一梯队 —— 缺了影响日常使用

| 项 | 需求信号 | 内容 | 工作量 | 验收 |
|---|---|---|---|---|
| **A 工作流库** | 现在每次要从头搭图，或靠 `workflow_*` 工具手工导 | 读 ComfyUI 自有 `userdata/workflows` 列表 → 面板下拉 → 一键载入编辑器；标出当前打开的工作流 | 中（新 host 路由 + 面板列表） | 下拉能列出、点一下图进来、`npm test` 过 |
| **N `comfyui_assets` 工具** | 模型看不到产出，无法「拿上次那张图当参考」 | 新工具：列资产（filename/url/seed/时间），支持按 promptId 取一组 | 低 | `host-smoke` 用例 + 真机让模型列出刚生成的图 |

### 第二梯队 —— 体验明显提升

| 项 | 内容 | 工作量 |
|---|---|---|
| **D 状态四卡** | 显存 / 内存 / 队列 / 活动 + 真实队列进度（`/system_stats`、`/queue` 已有） | 低-中 |
| **F A1111 参数清理** | 粘进来的 `Steps/CFG/Sampler/Size` 参数堆清掉并还原默认（纯前端） | 低 |
| **U UI 自检** | 把「资产按钮 / 缺模型 chip / lightbox」加进 `npm run ui` 清单，锁住 UI 回归 | 低 |

### 第三梯队 —— 重度用户

| 项 | 内容 | 工作量 |
|---|---|---|
| **H LoRA 快捷编辑** | 选文件、model/CLIP 权重、启用/绕过（直接改画布节点） | 中 |
| **E 提示词转写 + 中→英** | 按 checkpoint 判断 tag 模型 vs 自然语言模型；中文参考翻译 | 中 |

### 长尾 —— 等真有需求再做

| 项 | 内容 | 前置 |
|---|---|---|
| **G 首连增强** | 地址可编辑 + 局域网扫描 + 自动重连 | 需要 `dsh_comfyui` domain 新增设置表（`upstream` 目前由配置固定） |
| **B2 批量导出** | 产物 / 工作流 ZIP、相册视图 | 需要先有目录/相册视图 |
| **T 标签 / 收藏** | 需要 `dsh_comfyui` 新表 | — |

### 明确不做

| 反面清单 | 原因 |
|---|---|
| 自研简化节点编辑器 | 我们内嵌的是真实 LiteGraph 编辑器 |
| 自研 UI→API 工作流转换器 | 走官方 `/prompt` 更稳 |
| 改官方 / 上游 `node_modules` | 用户既有规矩 |

---

## 三、发版计划（0.11.0，攒够再做）

- **内容**：前端版本戳 1.58.5 + 缺模型提示 + 资产库（即 `bb189fe` 这一批）
- **步骤**（`AGENTS.md` 的发布流程）：
  1. `package.json` 升版本
  2. `CHANGELOG.md` 把 `[Unreleased]` 定日期为 `[0.11.0] - YYYY-MM-DD`
  3. `npm run market`（写 `market/index.json`）
  4. `npm test` 后提交 index
  5. `git tag v0.11.0` 打第二个提交，`push origin main --tags`
  6. 可选：`npm publish --access public`

---

## 四、已知欠账 / 待观察

1. **`npm run ui` 尚未覆盖新 UI**：资产按钮、缺模型 chip、lightbox 只有 `client-ops` 的渲染树断言，没有真浏览器回归。
2. **`npm run contract` 未跑过**：需要 `../deepseek-harness` 的已构建 checkout（本机没有），CI 里也只跑 `npm test`。
3. **面板偶发「编辑器未加载」**：在"隔离实例 + 内嵌真实 ComfyUI"场景里出现过一次（随后恢复正常），真机未复现，未深究。
4. **前端 1.58.5 只验证了读 / 改 / 截图**：运行链路未验（本机 ComfyUI 零模型，`comfyui_run` 跑不出结果）。

---

## 五、关键坑备忘（再开发前先看）

- **客户端模块 `inject` 必须声明服务名**，否则 `cannot get property "sidebarRightTabs" without inject` ⇒ 整个插件在启动页报 `1 entry did not activate`（这是三次启动失败的根因）。
- **`conversation.header` 是 conversation 包自占的 single 槽**，外部注册会把包顶掉并连累 13 个插件；头部按钮要用 `conversation.session.header.utilities`（list 槽）。
- **右栏 tab 要先 `ctx.sidebarRightTabs.register` 声明**（带 `guide`），再给 `sidebar.right.pane.tab` 主体；只注册主体不会出现任何入口。
- **轮询陷阱**：`servicePollMs` 在服务健康时是 30s，新加的实时数据别搭上去；独立的读要自带节奏。
- **临时实例/脚本用完立刻删**：用户会检查工作区；`/e/...` 传给 node/curl 会被 MSYS 转成 `E:\e\...`，要么用 `E:/...` 形式，要么走 stdin。
- 参考仓库：`xingyeai23/dsh-comfyui-studio`（MIT，工作流库/lightbox/缺模型/LoRA 可抄形态），`mangfufu/dsh-comfyui-web`（无 LICENSE，只能读 API 用法，不能 fork）。
