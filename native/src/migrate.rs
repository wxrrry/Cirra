use crate::{json, Result, Value};
use std::{
    collections::HashSet,
    env, fs,
    os::windows::fs::MetadataExt,
    path::{Path, PathBuf},
};
const MAX_FILE: u64 = 32 * 1024 * 1024;
fn regular(p: &Path) -> bool {
    p.symlink_metadata()
        .is_ok_and(|m| m.file_attributes() & 0x400 == 0)
}
fn read(p: &Path) -> Option<Value> {
    if !regular(p) || p.metadata().ok()?.len() > MAX_FILE {
        return None;
    }
    let b = fs::read(p).ok()?;
    serde_json::from_slice(b.strip_prefix(&[239, 187, 191]).unwrap_or(&b)).ok()
}
fn dirs(p: &Path) -> Vec<PathBuf> {
    if !regular(p) {
        return vec![];
    }
    fs::read_dir(p)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| regular(p) && p.is_dir())
        .collect()
}
fn supported(p: &Path) -> bool {
    ["Preferences", "Bookmarks", "Extensions"]
        .iter()
        .any(|k| p.join(k).exists())
}
pub fn discover() -> Vec<(String, PathBuf)> {
    let mut out = vec![];
    for (n, base, folder) in [
        ("Chrome", "LOCALAPPDATA", r"Google\Chrome\User Data"),
        ("Edge", "LOCALAPPDATA", r"Microsoft\Edge\User Data"),
        (
            "Brave",
            "LOCALAPPDATA",
            r"BraveSoftware\Brave-Browser\User Data",
        ),
        ("Vivaldi", "LOCALAPPDATA", r"Vivaldi\User Data"),
        ("Yandex", "LOCALAPPDATA", r"Yandex\YandexBrowser\User Data"),
        ("Chromium", "LOCALAPPDATA", r"Chromium\User Data"),
        ("Opera", "APPDATA", r"Opera Software\Opera Stable"),
        ("Opera GX", "APPDATA", r"Opera Software\Opera GX Stable"),
    ] {
        let Some(base) = env::var_os(base) else {
            continue;
        };
        let root = PathBuf::from(base).join(folder);
        if supported(&root) {
            out.push((n.to_string(), root.clone()))
        }
        for p in dirs(&root) {
            let part = p.file_name().unwrap_or_default().to_string_lossy();
            if (part == "Default" || part.starts_with("Profile ")) && supported(&p) {
                out.push((format!("{n} / {part}"), p))
            }
        }
    }
    out.sort();
    out
}
fn url(s: &str) -> bool {
    (s.starts_with("https://") || s.starts_with("http://")) && !s.contains(['\n', '\r'])
}
fn bookmarks(p: &Path) -> Vec<Value> {
    fn walk(node: &Value, path: &str, out: &mut Vec<Value>, seen: &mut HashSet<String>) {
        if let Some(u) = node["url"].as_str().filter(|s| url(s)) {
            if seen.insert(format!("{path}\0{u}")) {
                out.push(json!({"url":u,"group":path,"name":node["name"].as_str().unwrap_or(u)}))
            }
        } else if let Some(list) = node["children"].as_array() {
            let sub = [path, node["name"].as_str().unwrap_or("")]
                .into_iter()
                .filter(|s| !s.is_empty())
                .collect::<Vec<_>>()
                .join(" / ");
            for c in list {
                walk(c, &sub, out, seen)
            }
        }
    }
    let mut out = vec![];
    let mut seen = HashSet::new();
    if let Some(b) = read(&p.join("Bookmarks")) {
        for v in b["roots"].as_object().into_iter().flatten().map(|(_, v)| v) {
            walk(v, "", &mut out, &mut seen)
        }
    }
    out
}
fn settings(p: &Path) -> Value {
    let mut result = json!({});
    let Some(pref) = read(&p.join("Preferences")) else {
        return result;
    };
    if let Some(home) = pref["homepage"].as_str().filter(|s| url(s)) {
        result["homepage"] = home.into()
    }
    if let Some(ask) = pref
        .pointer("/download/prompt_for_download")
        .and_then(Value::as_bool)
    {
        result["askDownload"] = ask.into()
    }
    if let Some(v) = pref
        .pointer("/session/restore_on_startup")
        .and_then(Value::as_u64)
    {
        if v == 1 || v == 5 {
            result["restore"] = (v == 1).into()
        }
    }
    if let Some(s) = pref
        .pointer("/intl/accept_languages")
        .and_then(Value::as_str)
    {
        let first = s.split(',').next().unwrap_or("");
        if let Some(lang) = [
            "en-US", "en-GB", "de-DE", "es-ES", "fr-FR", "ru-RU", "ja-JP", "zh-CN",
        ]
        .iter()
        .find(|l| **l == first || l.starts_with(&format!("{first}-")))
        {
            result["locale"] = json!(lang)
        }
    }
    let engine = pref
        .pointer("/default_search_provider_data/template_url_data/keyword")
        .or_else(|| pref.pointer("/default_search_provider/keyword"))
        .and_then(Value::as_str)
        .unwrap_or("");
    for (keyword, name) in [
        ("google.com", "Google"),
        ("bing.com", "Bing"),
        ("duckduckgo.com", "DuckDuckGo"),
        ("search.brave.com", "Brave"),
    ] {
        if engine == keyword {
            result["engine"] = name.into()
        }
    }
    result
}
fn extensions(p: &Path) -> Vec<(PathBuf, Value)> {
    let mut out = vec![];
    for dir in dirs(&p.join("Extensions")) {
        let id = dir.file_name().unwrap_or_default().to_string_lossy();
        if id.len() != 32 || !id.bytes().all(|c| (b'a'..=b'p').contains(&c)) {
            continue;
        }
        let Some(v) = dirs(&dir)
            .into_iter()
            .filter(|d| d.join("manifest.json").is_file())
            .max_by_key(|d| {
                d.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .split(['.', '_'])
                    .map(|s| s.parse::<u32>().unwrap_or(0))
                    .collect::<Vec<_>>()
            })
        else {
            continue;
        };
        let Some(m) = read(&v.join("manifest.json")) else {
            continue;
        };
        let Some(name) = m["name"].as_str() else {
            continue;
        };
        let mut title = name.to_owned();
        if let Some(msg) = name
            .strip_prefix("__MSG_")
            .and_then(|s| s.strip_suffix("__"))
        {
            let locale = m["default_locale"].as_str().unwrap_or("en");
            let base = v.join("_locales");
            if locale
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
                && regular(&base)
                && regular(&base.join(locale))
            {
                if let Some(lang) = read(&base.join(locale).join("messages.json")) {
                    if let Some(t) = lang[msg]["message"].as_str() {
                        title = t.to_string()
                    }
                }
            }
        }
        let info = json!({"name":title,"id":id,"version":m["version"],"manifest":m["manifest_version"],"permissions":m["permissions"],"hosts":m["host_permissions"]});
        out.push((v, info))
    }
    out.sort_by_key(|(_, m)| m["name"].to_string());
    out
}
pub fn inspect(p: &Path) -> Result<Value> {
    if !supported(p) {
        return Err("Choose a Chromium profile such as Default or Profile 1".into());
    }
    Ok(
        json!({"count":bookmarks(p).len(),"settings":settings(p),"extensions":extensions(p).into_iter().map(|(_,v)|v).collect::<Vec<_>>() }),
    )
}
fn copy_dir(src: &Path, dst: &Path, bytes: &mut u64, depth: usize) -> Result<()> {
    if depth > 40 || !regular(src) {
        return Err("Unsafe extension directory".into());
    }
    fs::create_dir(dst)?;
    for e in fs::read_dir(src)? {
        let file = e?.path();
        let name = file.file_name().ok_or("Missing name")?;
        if name == "_metadata" {
            continue;
        }
        if !regular(&file) {
            return Err("Links are not supported".into());
        }
        let to = dst.join(name);
        if file.is_dir() {
            copy_dir(&file, &to, bytes, depth + 1)?
        } else if file.is_file() {
            *bytes += file.metadata()?.len();
            if *bytes > 256 * 1024 * 1024 {
                return Err("Extension exceeds 256 MiB".into());
            }
            fs::copy(file, to)?;
        }
    }
    Ok(())
}
pub fn apply(p: &Path, root: &Path, d: &Value) -> Result<Value> {
    let mut out = json!({"links":[],"settings":{},"copied":[],"failed":[]});
    if d["bookmarks"] == true {
        out["links"] = json!(bookmarks(p))
    }
    if d["settings"] == true {
        out["settings"] = settings(p)
    }
    let selected = d["extensions"]
        .as_array()
        .ok_or("Missing extension selection")?;
    if selected.is_empty() {
        return Ok(out);
    }
    let base = root.join("Imported");
    fs::create_dir_all(&base)?;
    let mut copied = vec![];
    let mut failed = vec![];
    for (dir, meta) in extensions(p) {
        if !selected.contains(&meta["id"]) {
            continue;
        }
        let id = meta["id"].as_str().unwrap_or_default();
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?
            .as_nanos();
        let folder = base.join(format!("{id}-{stamp}"));
        match copy_dir(&dir, &folder, &mut 0, 0) {
            Ok(()) => copied.push(json!({"path":folder,"name":meta["name"]})),
            Err(_) => failed.push(meta["name"].clone()),
        }
    }
    out["copied"] = json!(copied);
    out["failed"] = json!(failed);
    Ok(out)
}
#[test]
fn transfer_only_selected_data() -> Result<()> {
    let p = env::temp_dir().join(format!(
        "cirra-transfer-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?
            .as_nanos()
    ));
    fs::create_dir(&p)?;
    fs::write(
        p.join("Bookmarks"),
        r#"{"roots":{"bar":{"name":"Tools","children":[{"name":"Sample","url":"https://example.org/"},{"url":"javascript:alert(1)"}]}}}"#,
    )?;
    fs::write(
        p.join("Preferences"),
        r#"{"homepage":"https://example.org/","unknown":"omit","download":{"prompt_for_download":false}}"#,
    )?;
    assert_eq!(inspect(&p)?["count"], 1);
    let data = apply(
        &p,
        &p,
        &json!({"extensions":[],"settings":true,"bookmarks":false}),
    )?;
    assert_eq!(
        data["settings"],
        json!({"homepage":"https://example.org/","askDownload":false})
    );
    assert_eq!(data["links"], json!([]));
    for f in ["Bookmarks", "Preferences"] {
        fs::remove_file(p.join(f))?
    }
    fs::remove_dir(p)?;
    Ok(())
}
