# CampusForge

## Windows 快速启动

[下载 Windows 版及源码](https://github.com/Mythnocode/CampusForge/archive/refs/heads/main.zip)，完整解压到可写目录，再双击下列文件。请保留 build、web 和 data 文件夹。

| 入口 | 用途 |
| --- | --- |
| XPU-Web.cmd | 打开三维地图 |
| XPU-Editor.cmd | 打开地图编辑器 |
| XPU.cmd | 打开命令行，输入 /help 查看命令 |

以上三个入口已包含 Windows x64 程序和网页，无需安装编译器或 Node.js。使用网页时保持终端开启。浏览器未自动打开时访问 [本地地图](http://127.0.0.1:8876/)。多个副本共用 8876 端口，切换版本前请先关闭旧服务。

## MCP

仅 AI 客户端接入需要 [Node.js LTS 和 npm](https://nodejs.org/)。在项目根目录使用 .mcp.json 启动 XPU-MCP.cmd。首次运行需要联网安装依赖并编译，等待客户端发送请求时空白属于正常现象。
