# Lume Merged

Windows 桌面合并应用：底部全宽 Dock + 顶部悬浮灵动岛 + 桌面组件，一个软件搞定。

## 功能
- 全宽常驻 Dock：开始/搜索/歌词区、应用图标与运行标记、网速/蓝牙外设电量/宿舍电量/手机手表电量/考试倒计时/托盘/时钟/CPU 内存数据区
- 灵动岛悬浮 overlay：不占顶部黑边，全屏自动隐藏，Ctrl+Alt+I 手动隐藏；额度、媒体活动、天气、剪贴板、截图
- 桌面组件：月历、考试倒计时、宿舍电量、额度、外设电量
- 双击桌面隐藏/显示图标、一键勿扰（只静音聊天应用）、桌面整理方案生成
- macOS 液态玻璃审美，低内存占用，开机自启

## 身份与数据
- 应用标识 `com.lumemerged.app`，程序 `lume-merged.exe`，数据目录独立，全新干净启动
- 宿舍电量读 `D:\QQ聊天记录\dianfei_auto.log`；额度/手机/手表/考试数据走应用数据目录 `extra-data.json`

## 构建
Windows 本机双击 `install.bat`（由 install-bat.txt 改名）一键编译安装。需要 Rust + VS Build Tools。
