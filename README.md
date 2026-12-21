# CampusForge

[在线浏览临潼校区三维地图](https://mythnocode.github.io/CampusForge/) · 支持地点搜索和步行路线规划。

每次推送到 `main`，GitHub Actions 都会将根目录的独立版 `index.html` 和 Three.js 许可文件发布到 GitHub Pages。修改 `web/src` 或本地编辑器数据不会自动同步到独立版。金花校区、地图编辑和 AI 功能请使用下方 Windows 版。

## 临潼校区导航演示

搜索或点击地点查看简介。打开「路线」选择起终点，点击「查看路网与 Dijkstra 演示」。拖动平移，放大查看边权，点选路段查看估算长度。选择「单步」观察相邻顶点的距离更新，选择「结果」查看最短路径和顶点序列。

演示使用原始临潼路网的 314 个顶点与 355 条无向边，44 个地点通过道路接入点参与计算。编辑后的道路和建筑位置不会改变演示。简介按场所用途编写，实际服务以学校公告为准。

修改 `core/places.inc` 或 `web/src/demo.js` 后，在仓库根目录运行 `node scripts/demo.mjs --sync` 更新独立页面，再运行 `npm --prefix web run build` 更新本地网页。Pages 部署时自动执行同步步骤。

## Windows 快速启动

[下载 Windows 版及源码](https://github.com/Mythnocode/CampusForge/archive/refs/heads/main.zip)，完整解压到可写目录，再双击下列文件。请保留全部文件及目录，包括 runtime.zip。

| 入口 | 用途 |
| --- | --- |
| XPU-Web.cmd | 打开三维地图 |
| XPU-Editor.cmd | 打开地图编辑器 |
| XPU.cmd | 打开命令行，输入 /help 查看命令 |

以上三个入口已包含 Windows x64 程序和网页，无需安装编译器或 Node.js。首次运行会自动解压随附的 Node.js 和 MCP 依赖，请等待几秒。使用网页时保持终端开启。浏览器未自动打开时访问 [本地地图](http://127.0.0.1:8876/)。多个副本共用 8876 端口，切换版本前请先关闭旧服务。

## 连接模型 API

1. 关闭旧版本的终端和 MCP 服务，避免端口 8876 仍由旧版本占用。双击 XPU-Web.cmd，点击左上角「大模型 API」，也可以从编辑器顶部打开。服务启动后可直接访问 [API 设置](http://127.0.0.1:8876/?api=1)。
2. 输入兼容 Chat Completions 的完整 HTTPS 地址（例如 https://example.com/v1/chat/completions，请换成服务商地址）、模型 ID 和 API Key。本地服务也可用 http://127.0.0.1:11434/v1/chat/completions 。填写模型实际名称，不要只填域名。
3. 点击「保存并测试」。先保存后发送短消息，可能产生少量费用。能连接不代表模型支持图片或能按要求返回 JSON。
4. 从首页设置窗口点击「打开 AI 辅助建图」，或在编辑器中点击「AI 辅助」。输入「把图书馆向东移动 2 米」，可选上传一张不超过 3 MB 的 PNG 或 JPEG。点击「生成建议」和「新建草稿预览」，核对后提交或放弃。照片需要支持视觉的模型。

CLI 用户运行 XPU.cmd，单独输入 /api，依次填写地址、模型和密钥。密钥输入不回显。地址不变时留空保留原密钥，换地址请重新填写，输入单个减号可清除。示例命令依次为

~~~text
/api status
/api test
/ai 把图书馆向东移动 2 米
/diff
/preview
~~~

满意后输入 /commit，不满意输入 /cancel。/ai 创建某学校某校区 会进入单独的校园生成流程，可能直接创建新校区，需要网络。

三个入口共用本机 C 服务。设置经 Windows DPAPI 加密保存在 data/ai.dat，针对当前 Windows 用户和这份解压目录。没有保存配置时可读取启动进程的 XPU_AI_URL、XPU_AI_MODEL、XPU_AI_KEY。不要把密钥填进聊天、MCP 配置或提交到仓库。使用外部模型时，服务会收到指令、建筑摘要和所选照片。联网照片建模与视觉质检还会发送对应的照片或截图。仅使用可信服务和本地客户端。

## MCP 接入教程

MCP 使用本机 stdio。Agent 直接调用地图工具不需要另配模型 API。只有 ai_plan 等委托外部模型处理的功能才使用上述配置。

1. 将项目完整解压到固定位置，例如 D:\CampusForge。建议先打开 XPU-Editor.cmd 查看地图并完成首次解压。
2. 支持项目级 .mcp.json 的客户端可直接从项目根目录打开并启用 campus-forge。其他客户端选择添加本地 stdio 服务。以下是 mcpServers 格式示例，按实际路径修改，JSON 里的反斜杠需要成对写。

~~~json
{
  "mcpServers": {
    "campus-forge": {
      "command": "cmd.exe",
      "args": ["/d", "/c", "D:\\CampusForge\\XPU-MCP.cmd"]
    }
  }
}
~~~

使用 TOML 配置的 Codex 客户端可在 config.toml 中添加以下段落。若已有同名项请更新原配置。

~~~toml
[mcp_servers.campus-forge]
command = "cmd.exe"
args = ["/d", "/c", "XPU-MCP.cmd"]
cwd = 'D:\CampusForge'
~~~

3. 重启客户端或重新加载 MCP，允许启动你信任的本地服务。无需手动双击 XPU-MCP.cmd，它直接运行时会等待标准输入。
4. 发给 Agent「调用 campus_list 列出校区，再用 ai_config 检查模型是否已配置，不修改地图」。应看到 lintong 等校区。ai_config 不返回密钥。
5. 试用「在临潼校区用 edit_begin 创建草稿，查找图书馆并用 building_move 向东移 2 米。用同一 draft 调用 edit_preview 和 graph_validate，给我预览链接，先不要提交」。确认后让 Agent 调用 edit_commit，或用 edit_cancel 放弃。ai_plan 只返回建议。

无法连接时检查解压路径、runtime.zip、可写权限及旧端口占用。截图和自动视觉检查需要 Microsoft Edge。地图、CLI 和 MCP 使用同一个本机服务，关闭最先启动服务的窗口后可能需要重连。

## 运行时

Windows x64 运行包随附 Node.js v24.12.0 和按 mcp/package-lock.json 安装的生产依赖，许可证随 runtime.zip 提供。构建前端和 MCP 源码需要另行提供 npm。使用 CMake 和 MinGW 构建 C 后端。
