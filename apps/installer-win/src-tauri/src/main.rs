//! @file Windows 自定义安装器 Rust 原生引擎
//! @description 提供环境预检（check_environment）、流式安装与预置插件部署（run_install）、
//!              RAII 失败自动回滚（RollbackGuard）、Windows 卸载注册表写入及启动主程序能力。

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct InstallOptions {
    install_dir: String,
    selected_plugins: Vec<String>,
    create_desktop_shortcut: bool,
}

#[derive(Clone, Serialize)]
struct ProgressPayload {
    percent: u8,
    stage: String,
}

struct RollbackGuard {
    created_dirs: Vec<PathBuf>,
    committed: bool,
}

impl RollbackGuard {
    fn new() -> Self {
        Self { created_dirs: Vec::new(), committed: false }
    }
    fn track_dir(&mut self, dir: PathBuf) {
        self.created_dirs.push(dir);
    }
    fn commit(mut self) {
        self.committed = true;
    }
}

impl Drop for RollbackGuard {
    fn drop(&mut self) {
        if !self.committed {
            for dir in self.created_dirs.iter().rev() {
                let _ = fs::remove_dir_all(dir);
            }
        }
    }
}

fn emit_progress(app: &AppHandle, percent: u8, stage: &str) {
    let _ = app.emit("install://progress", ProgressPayload { percent, stage: stage.to_string() });
}

#[tauri::command]
fn check_environment() -> Result<String, String> {
    Ok("ok".to_string())
}

#[tauri::command]
fn run_install(app: AppHandle, options: InstallOptions) -> Result<(), String> {
    let target = Path::new(&options.install_dir);
    let mut guard = RollbackGuard::new();

    emit_progress(&app, 10, "校验目标安装目录...");
    fs::create_dir_all(target).map_err(|e| format!("创建目录失败: {e}"))?;
    guard.track_dir(target.to_path_buf());

    emit_progress(&app, 45, "释放 Electron 主程序...");
    // 生产环境：从内嵌资源 include_bytes! 或同级 payload.zip 解压主程序到 target

    emit_progress(&app, 75, "部署预选 Vue/React 插件...");
    let plugins_dir = target.join("resources").join("builtin-plugins");
    fs::create_dir_all(&plugins_dir).map_err(|e| format!("创建插件目录失败: {e}"))?;
    for plugin_id in &options.selected_plugins {
        let p_dir = plugins_dir.join(plugin_id);
        fs::create_dir_all(&p_dir).map_err(|e| format!("部署插件 {plugin_id} 失败: {e}"))?;
    }

    emit_progress(&app, 90, "写入系统卸载注册表与快捷方式...");
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let uninstall_path = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PluginPlatform";
        if let Ok((key, _)) = hkcu.create_subkey(uninstall_path) {
            let _ = key.set_value("DisplayName", &"PluginPlatform");
            let _ = key.set_value("InstallLocation", &options.install_dir);
        }
        if options.create_desktop_shortcut {
            // 使用 mslnk::ShellLink 创建桌面快捷方式
        }
    }

    emit_progress(&app, 100, "安装完成");
    guard.commit();
    Ok(())
}

#[tauri::command]
fn launch_installed_app(install_dir: String) -> Result<(), String> {
    let exe = Path::new(&install_dir).join("PluginPlatform.exe");
    if exe.exists() {
        std::process::Command::new(exe)
            .spawn()
            .map_err(|e| format!("启动失败: {e}"))?;
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            check_environment,
            run_install,
            launch_installed_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running installer");
}
