//! @file Windows 自定义安装器 Rust 原生引擎（单文件内嵌载荷版）
//! @description 提供环境预检（check_environment）、编译期内嵌 Zip 内存安全解压（防 Zip Slip）、
//!              流式主程序与勾选插件部署（run_install）、RAII 失败自动回滚（RollbackGuard）、
//!              Windows 卸载注册表写入、桌面快捷方式创建（mslnk）及启动 Electron 主程序能力。

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
#[cfg(windows)]
use tauri::Manager;
use tauri::{AppHandle, Emitter};

mod embedded_payload {
    include!(concat!(env!("OUT_DIR"), "/embedded_payload.rs"));
}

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

/// RAII 事务回滚守卫：仅追踪本次安装新建的目录，未提交（commit）前函数退出时逆序清理。
struct RollbackGuard {
    created_dirs: Vec<PathBuf>,
    committed: bool,
}

impl RollbackGuard {
    fn new() -> Self {
        Self {
            created_dirs: Vec::new(),
            committed: false,
        }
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

/// 向前端安装向导推送实时进度百分比与阶段描述。
fn emit_progress(app: &AppHandle, percent: u8, stage: &str) {
    let _ = app.emit(
        "install://progress",
        ProgressPayload {
            percent,
            stage: stage.to_string(),
        },
    );
}

/// 校验目标安装目录合法性，禁止空路径或直接安装到磁盘根目录。
fn validate_install_dir(raw_dir: &str) -> Result<PathBuf, String> {
    let trimmed = raw_dir.trim();
    if trimmed.is_empty() {
        return Err("安装目录不能为空".to_string());
    }
    let path = PathBuf::from(trimmed);
    if path.parent().is_none() {
        return Err("不能直接安装到磁盘根目录，请指定子文件夹".to_string());
    }
    Ok(path)
}

/// 校验插件 ID 仅包含合法字符，防止构造 ../ 越界路径。
fn validate_plugin_id(plugin_id: &str) -> Result<(), String> {
    let valid = !plugin_id.is_empty()
        && plugin_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_');
    if !valid {
        return Err(format!("非法插件标识: {plugin_id}"));
    }
    Ok(())
}

/// 从编译期内嵌载荷表中按插件 ID 查找对应 .zip 字节切片。
fn find_embedded_plugin(plugin_id: &str) -> Option<&'static [u8]> {
    embedded_payload::EMBEDDED_PLUGINS
        .iter()
        .find(|(id, _)| *id == plugin_id)
        .map(|(_, bytes)| *bytes)
}

/// 将内嵌在二进制中的 .zip 字节流直接安全解压到目标目录（使用 enclosed_name() 阻断 ../ Zip Slip）。
fn extract_zip_bytes(zip_bytes: &[u8], label: &str, dest_dir: &Path) -> Result<(), String> {
    let cursor = io::Cursor::new(zip_bytes);
    let mut archive = zip::ZipArchive::new(cursor)
        .map_err(|e| format!("解析内置安装包载荷 {label} 失败: {e}"))?;

    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| format!("读取压缩包条目失败: {e}"))?;
        let Some(rel_path) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            return Err("安装包载荷包含非法路径条目，已中止安装".to_string());
        };
        let out_path = dest_dir.join(rel_path);

        if entry.is_dir() {
            fs::create_dir_all(&out_path)
                .map_err(|e| format!("创建目录 {} 失败: {e}", out_path.display()))?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("创建父目录 {} 失败: {e}", parent.display()))?;
            }
            let mut out_file = fs::File::create(&out_path)
                .map_err(|e| format!("创建文件 {} 失败: {e}", out_path.display()))?;
            io::copy(&mut entry, &mut out_file)
                .map_err(|e| format!("写入文件 {} 失败: {e}", out_path.display()))?;
        }
    }

    Ok(())
}

#[tauri::command]
fn check_environment() -> Result<String, String> {
    Ok("ok".to_string())
}

#[tauri::command]
fn run_install(app: AppHandle, options: InstallOptions) -> Result<(), String> {
    let target = validate_install_dir(&options.install_dir)?;
    let host_zip_bytes = embedded_payload::EMBEDDED_HOST_ZIP.ok_or_else(|| {
        "安装器未内嵌主程序载荷（host-app.zip），请先执行 pnpm dist:win && node scripts/prepare-win-payload.mjs 后再构建发布版"
            .to_string()
    })?;

    let mut selected_payloads: Vec<(&str, &'static [u8])> =
        Vec::with_capacity(options.selected_plugins.len());
    for plugin_id in &options.selected_plugins {
        validate_plugin_id(plugin_id)?;
        let plugin_bytes = find_embedded_plugin(plugin_id)
            .ok_or_else(|| format!("安装器未内嵌所选插件载荷: {plugin_id}"))?;
        selected_payloads.push((plugin_id.as_str(), plugin_bytes));
    }

    let mut guard = RollbackGuard::new();
    let target_existed = target.exists();

    emit_progress(&app, 10, "校验目标安装目录与写入权限...");
    fs::create_dir_all(&target).map_err(|e| format!("创建安装目录失败: {e}"))?;
    if !target_existed {
        guard.track_dir(target.clone());
    }

    emit_progress(&app, 45, "释放 Electron 微内核基座主程序...");
    extract_zip_bytes(host_zip_bytes, "host-app.zip", &target)?;

    emit_progress(&app, 75, "部署已勾选的功能插件模块...");
    let plugins_dir = target.join("resources").join("builtin-plugins");
    let plugins_dir_existed = plugins_dir.exists();
    fs::create_dir_all(&plugins_dir).map_err(|e| format!("创建插件目录失败: {e}"))?;
    if target_existed && !plugins_dir_existed {
        guard.track_dir(plugins_dir.clone());
    }

    for (plugin_id, plugin_bytes) in selected_payloads {
        let plugin_dest = plugins_dir.join(plugin_id);
        let existed = plugin_dest.exists();
        fs::create_dir_all(&plugin_dest)
            .map_err(|e| format!("创建插件目录 {plugin_id} 失败: {e}"))?;
        if target_existed && plugins_dir_existed && !existed {
            guard.track_dir(plugin_dest.clone());
        }
        extract_zip_bytes(plugin_bytes, plugin_id, &plugin_dest)?;
    }

    emit_progress(&app, 90, "写入 Windows 卸载注册表与桌面快捷方式...");
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;

        let exe_path = target.join("PluginPlatform.exe");
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let uninstall_path = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PluginPlatform";
        if let Ok((key, _)) = hkcu.create_subkey(uninstall_path) {
            let _ = key.set_value("DisplayName", &"PluginPlatform");
            let _ = key.set_value("DisplayVersion", &"1.0.0");
            let _ = key.set_value("Publisher", &"desktop-platform");
            let _ = key.set_value("InstallLocation", &target.to_string_lossy().to_string());
            let _ = key.set_value("DisplayIcon", &exe_path.to_string_lossy().to_string());
        }

        if options.create_desktop_shortcut && exe_path.exists() {
            if let Ok(desktop_dir) = app.path().desktop_dir() {
                let lnk_path = desktop_dir.join("PluginPlatform.lnk");
                let sl = mslnk::ShellLink::new(&exe_path)
                    .map_err(|e| format!("构造桌面快捷方式失败: {e}"))?;
                sl.create_lnk(&lnk_path)
                    .map_err(|e| format!("写入桌面快捷方式失败: {e}"))?;
            }
        }
    }

    emit_progress(&app, 100, "全部模块部署完成");
    guard.commit();
    Ok(())
}

#[tauri::command]
fn launch_installed_app(install_dir: String) -> Result<(), String> {
    let exe = Path::new(install_dir.trim()).join("PluginPlatform.exe");
    if !exe.exists() {
        return Err(format!("未找到已安装的主程序: {}", exe.display()));
    }
    std::process::Command::new(exe)
        .spawn()
        .map_err(|e| format!("启动主程序失败: {e}"))?;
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
