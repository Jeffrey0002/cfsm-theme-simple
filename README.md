# CF-Server-Monitor 简洁主题

Vue 3 + Vite 单页应用（hash 路由），为 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor/) 开发的第三方简洁卡片风主题。深浅色、标题、背景、语言跟随后台外观设置（`/api/config`）。

## 数据消耗设计（重要）

- `GET /api/config` 全页面生命周期只请求一次并缓存；`GET /api/servers` 首页只查一次。
- 实时更新全部走 WebSocket `batchUpdate`，无任何 `setInterval` 轮询 REST；首页渲染节流到最多每秒一次。
- 详情页用 `subscribe=<id>` 单独订阅，不用 `subscribe=all` 前端过滤。
- 首页三网小图只用 `/api/servers` 已返回的 `ping`/`loss` 窗口数组，绝不逐台查历史。
- 详情历史（含 ping/loss）只走 `/api/history/all?id=&hours=`，仅在用户切换时间范围时请求。
- 页面隐藏时关闭 WS，可见时补一次 REST 再重连；断线指数退避；遵守 `frontend_ws_timeout_minutes`。
- 主题只调用：`/api/config`、`/api/servers`、`/api/server`、`/api/history/all`、`/api/ws`、`POST /api/theme_options`。无管理页/登录页，管理入口跳 `/admin#/admin`。

## 本地开发

```bash
npm install
npm run dev
```

同源部署时 `apiBase` 自动用当前 origin；跨域部署在 `index.html` 的
`<meta name="api-base">` 填 Worker 地址（多站用逗号分隔）。

> ⚠️ 跨域部署提醒：每个 Worker 必须配置 `CORS_ALLOWED_ORIGINS` 环境变量
> （纯 origin、逗号分隔，例如 `https://your-theme.pages.dev`），否则浏览器会拦截请求。

## 构建

```bash
npm run build
```

产物只有 `dist/index.html` + `dist/assets/`，相对路径引用，可放到任意子路径。

## GitHub Actions 自动构建

推送 `main`/`master` 或手动触发 workflow，会自动构建并把产物**追加提交**到
`dist` 分支（保留每次 build 历史，不 force push），提交信息保留源码 commit 说明。

运行时配置通过仓库 **Secrets** 注入，不要把 Worker 地址写进仓库文件：

| Secret | 说明 |
|---|---|
| `API_BASE` | Worker 地址（同源部署可留空） |
| `TITLE` | 页面标题占位（运行时仍以 `/api/config` 为准） |
| `BACKGROUND_IMAGE` | 背景图占位 |
| `CSP_API` / `CSP_STATIC` | CSP 相关占位 |

启用前请在仓库设置里：

1. **Settings → Pages**：托管源选 `dist` 分支。
2. **Settings → Actions → General → Workflow permissions**：开启读写权限（`contents: write`）。

## 鉴权说明

- JWT 存 `localStorage.jwt_token`，请求带 `Authorization: Bearer`；公开站匿名可看。
- WS 同域靠 Cookie `cfsm_auth`，跨域在 URL 追加 `token=<jwt>`。
- Turnstile 按 `/api/config` 的 `turnstile_site_key` 渲染，验证凭证缓存复用
  （`X-Turnstile-Verified`）；401 跳 `/admin#/admin` 登录，403 清缓存重验。
