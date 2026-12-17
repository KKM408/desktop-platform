//! @file Tauri 2 构建脚本
//! @description 触发 tauri_build 生成 Windows 安装器所需的资源与权限清单。

fn main() {
    tauri_build::build()
}
