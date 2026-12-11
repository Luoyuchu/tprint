# tprint — Thermal Label Studio

> **Unofficial open-source Web Bluetooth thermal label studio**, compatible with M1-series 203 DPI BLE thermal printers. This is an independent open-source project and is not affiliated with or endorsed by any hardware manufacturer.
>
> **Live App (GitHub Pages)**: [https://luoyuchu.github.io/tprint/](https://luoyuchu.github.io/tprint/)

纯静态离线 / 在线通用的蓝牙便携热敏标签排版与打印工具（兼容 M1 系列 203 DPI 蓝牙热敏打印机，Oink UI 默认粉色风格）。无需后端服务器，打开即用。

## 核心功能

- **无接缝高速蓝牙打印（BLE `FF03` 流控 + LZO1X 压缩）**：
  - 支持 GATT 服务 `FF00`（`FF01` 状态与完成通知、`FF02` 写入、`FF03` 信用点流控），采用 `170 B` `writeValueWithoutResponse` 连续流式传输与纯 JS LZO1X-1 压缩，彻底消除 20 字节阻塞导致的分段走纸与横向白缝；在不支持 `FF03` 或低 MTU 环境下自动优雅回退到 `writeValueWithResponse`。
  - 连接时自动读取电量、浓度与打印头温度（`1B 12 73`），打印结束后监听 `dithering_finish` 精准衔接多份连打。
- **M1 纸仓偏移校准 & 底部安全区**：
  - 针对 HPRT M1 纸仓靠右限位的硬件特性，默认将任意纸宽（25 / 30 / 40 / 50 mm）补白打包为完整 `384 点`（`48 B/行`）`1B 61 00` 光栅流并靠右对齐，彻底修正窄纸偏左裁切。
  - 在右侧「画布设置 → 打印偏移校准」中支持切换 `靠右 · M1 默认 / 居中 / 靠左` 及 `X / Y` 毫米级微调（自动持久保存在本地浏览器）；顶部工具栏提供「安全区」非打印参考线，提示间隙纸底部约 `2.2 mm` 的起印裁切边界。
- **14 种热敏图像算法 & 全屏全景对比**：
  - 支持拖拽或 `⌘V` 粘贴图片，内置 9 种精细抖动算法（线稿增强 + Atkinson、Atkinson、蓝噪声、Stucki、蛇形 Floyd、45° 圆点网屏、8×8 漫画网点、5 阶平涂、二值阈值）与 5 种风格化艺术滤镜（日漫网点、XDoG 线稿、铜版木刻、橡皮章版画、雕版横纹），一键对比全部效果并实时查看 203 DPI 1-bit 点阵预览。
- **自由排版、分格裁剪与模板管理**：
  - 拖拽移动、磁吸对齐、四角等比缩放、顶部圆点旋转、水平/垂直斜切、5 阶实测热敏灰阶、反色、竖排文字、撤销/重做（`⌘Z` / `⌘⇧Z`）。
  - 一键 `2×2`、`2×3`、`3×3`、`1×4` 等分格裁剪、批量按行填字、自定义模板保存与 JSON 导入/导出、PNG 导出。

## 本地使用

1. 打开汉印 M1 电源，并退出手机端「汉码」APP 以释放蓝牙连接。
2. 在 Mac 上双击「打开 M1 打印.command」，或直接用 Google Chrome / Microsoft Edge 打开 `index.html`。
3. 点击右上角「连接打印机」，选择 `M1-` 开头的设备，核对顶部纸张尺寸与右侧「打印偏移校准」后即可打印。

## 线上静态部署

本工具为 100% 纯静态前端文件（`index.html`、`style.css`、`protocol.js`、`templates.js`、`renderer.js`、`app.js`），全部使用相对路径、无外部构建依赖，可直接部署到任意支持 **HTTPS** 的静态托管平台（Web Bluetooth API 要求在 `https://` 或 `localhost` 环境下运行）：

- **Cloudflare Pages**：将目录上传（或推送到 Git 仓库后直连），无需构建命令，输出目录设为 `/` 即可自动获得 HTTPS 域名。
- **GitHub Pages**：推送这 6 个静态文件到仓库根目录或 `docs/`，在仓库 `Settings → Pages` 中启用即可。
- **Vercel / Netlify**：直接拖拽目录或通过 CLI 部署（Framework Preset 选 `Other`）。
- **Nginx / Caddy 自建服务器**：将 6 个静态文件放入站点根目录并配置有效 TLS 证书，访问 `https://<your-domain>/` 即可在 Chrome / Edge 中直接连接蓝牙打印。
