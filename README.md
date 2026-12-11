# TPrint — Thermal Creative Studio

> **Unofficial open-source Web Bluetooth thermal creative studio**, compatible with 203 DPI BLE thermal printers (tested with HPRT M1). Independent open-source project, not affiliated with or endorsed by any hardware manufacturer.
>
> **Live App (GitHub Pages)**: [https://luoyuchu.github.io/tprint/](https://luoyuchu.github.io/tprint/)

纯静态离线 / 在线通用的蓝牙热敏创意排版与打印工具（Oink UI 默认粉色风格），无需后端服务器，打开即用。

## 核心功能

- **热敏创意工作台**：
  - 左侧三栏切换（`创作` / `分格` / `图层`）：支持图片、文字、压感手绘涂鸦、图形与分类贴纸/彩色表情，内置 8 款创意手账模板（拍立得、复古邮票、Mac 像素窗、斜角徽章、五阶灰阶色卡、手账拼贴、双格胶片等）与 6 款分格收纳模板。
  - **压感手绘涂鸦（Wacom / Apple Pencil / 鼠绘笔锋）**：支持 `PointerEvent` 硬件压感与速度笔锋控制、笔刷粗细、墨色深度与热敏抖动笔触；绘制完成后自动规整包围盒，可自由拖拽、缩放、旋转、斜切与继续补画。
  - **文字与彩色表情抖动**：支持 4 种灰度渲染模式（柔细抖动 Atkinson / 蓝噪声 / 8×8 网点 / 5 阶平涂）与 `10–100%` 连续墨色深度，彩色 Emoji 保留明暗层次并自动适配高度。
- **图像曲线、边缘增强、快捷排版、相框与 14 算法全景对比**：
  - **快捷操作与原位换图**：一键 `90°` 旋转、等比 `铺满`、`适应` 画布与水平 `镜像` 翻转；双击画布图片或直接将照片拖放到任意相框图片上即可原位替换，保留相框、角度与算法参数。
  - **交互式曲线编辑器**：内置实时亮度直方图、单调三次 Hermite 样条（点击加点、拖拽调节、双击删点）与 6 种常用预设（线性、简笔画、素雅、高反差、提亮、版画）。
  - **边缘提取与强化**：支持 `DoG 线稿`、`Sobel 轮廓`、`细节锐化`、`留白描边` 与 `0–100` 强度，可与全部 14 种热敏抖动/艺术风格自由叠加，并在全屏对比弹窗中同步预览。
  - **8 款相框模板**：无框、拍立得、邮票、35mm 胶片、双线画框、圆形徽章、手账胶带、复古 Mac 像素窗。
- **实时纸感浓度模拟 & 双模式存图**：
  - 顶部画布工具栏提供 `纸感` / `点阵` / `原阶` 三模式切换；`纸感` 模式根据 `35–95` 硬件加热浓度实时模拟热敏纸底色、墨色深度与高浓度热晕扩散。
  - 支持导出 **纸感分享图（3× 高清 PNG）** 与 **1-bit 原点阵 PNG**。
- **无接缝高速蓝牙打印（BLE `FF03` 流控 + LZO1X 压缩）与纸仓校准**：
  - 支持 GATT `FF00` 服务（`FF01` 状态与 `dithering_finish` 完成通知、`FF02` 写入、`FF03` 信用点流控），采用 `170 B` `writeValueWithoutResponse` 连续流式发送与 LZO1X-1 压缩，并支持低 MTU 自动回退。
  - 连接时通过 `1B 12 73` 读取电量、浓度与打印头温度；内置 `384 点`（`48 B/行`）纸仓基准对齐、X/Y 毫米微调偏移校准，以及底部 `~2.2 mm` 裁切安全参考线。

## 本地与线上使用

1. 打开兼容热敏打印机电源（如汉印 M1，并先断开手机端 APP 蓝牙占用）。
2. 使用支持 Web Bluetooth 的浏览器（Google Chrome / Microsoft Edge）访问线上 HTTPS 地址，或在本地启动静态服务 / 打开 `index.html`。
3. 点击右上角「连接」选择蓝牙设备，核对纸张尺寸与右侧「打印校准」即可打印。

本项目由 6 个纯静态文件组成（`index.html`、`style.css`、`protocol.js`、`templates.js`、`renderer.js`、`app.js`），无外部构建依赖，可直接部署到 GitHub Pages、Cloudflare Pages、Vercel、Netlify 或任意 HTTPS 静态服务器。
