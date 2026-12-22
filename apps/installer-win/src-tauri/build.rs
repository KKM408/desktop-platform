//! @file Tauri 2 构建脚本（编译期单文件载荷内嵌代码生成）
//! @description 扫描 src-tauri/payload/ 下的 host-app.zip 与 plugins/*.zip，
//!              在 OUT_DIR 生成 embedded_payload.rs（通过 include_bytes! 将全部载荷内嵌至单文件 .exe），
//!              随后触发 tauri_build 注入 Windows 图标与资源清单。

use std::env;
use std::fs;
use std::path::{Path, PathBuf};

fn emit_rerun_if_changed(path: &Path) {
    println!("cargo:rerun-if-changed={}", path.display());
}

fn main() {
    let manifest_dir = PathBuf::from(
        env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR must be set"),
    );
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR must be set"));
    let profile = env::var("PROFILE").unwrap_or_else(|_| "debug".to_string());

    let payload_dir = manifest_dir.join("payload");
    let host_zip_path = payload_dir.join("host-app.zip");
    let plugins_dir = payload_dir.join("plugins");

    emit_rerun_if_changed(&payload_dir);
    emit_rerun_if_changed(&host_zip_path);
    emit_rerun_if_changed(&plugins_dir);

    let host_zip_exists = host_zip_path.is_file();
    if profile == "release" && !host_zip_exists {
        panic!(
            "Release build requires {}. Run `pnpm dist:win && node scripts/prepare-win-payload.mjs` first.",
            host_zip_path.display()
        );
    }

    let mut plugin_entries: Vec<(String, PathBuf)> = Vec::new();
    if plugins_dir.is_dir() {
        let entries = fs::read_dir(&plugins_dir)
            .expect("Failed to read payload/plugins directory");
        for entry in entries {
            let entry = entry.expect("Failed to read payload/plugins entry");
            let path = entry.path();
            if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("zip") {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    emit_rerun_if_changed(&path);
                    plugin_entries.push((stem.to_string(), path));
                }
            }
        }
    }
    plugin_entries.sort_by(|a, b| a.0.cmp(&b.0));

    if profile == "release" && plugin_entries.is_empty() {
        panic!(
            "Release build requires at least one plugin zip in {}. Run `node scripts/prepare-win-payload.mjs` first.",
            plugins_dir.display()
        );
    }

    let mut generated = String::new();
    if host_zip_exists {
        let path_literal = format!("{:?}", host_zip_path.to_string_lossy());
        generated.push_str(&format!(
            "pub const EMBEDDED_HOST_ZIP: Option<&'static [u8]> = Some(include_bytes!({path_literal}) as &'static [u8]);\n"
        ));
    } else {
        generated.push_str("pub const EMBEDDED_HOST_ZIP: Option<&'static [u8]> = None;\n");
    }

    generated.push_str("pub const EMBEDDED_PLUGINS: &[(&'static str, &'static [u8])] = &[\n");
    for (plugin_id, zip_path) in &plugin_entries {
        let id_literal = format!("{plugin_id:?}");
        let path_literal = format!("{:?}", zip_path.to_string_lossy());
        generated.push_str(&format!(
            "    ({id_literal}, include_bytes!({path_literal}) as &'static [u8]),\n"
        ));
    }
    generated.push_str("];\n");

    let output_file = out_dir.join("embedded_payload.rs");
    fs::write(&output_file, generated).expect("Failed to write embedded_payload.rs");

    tauri_build::build();
}
