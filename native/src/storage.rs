use crate::{json, Result, Value};
use std::{fs, io::Write, path::Path};
const KEYS: [&str; 4] = ["profile", "downloads", "vault", "extensions"];
pub fn load(root: &Path) -> Result<Value> {
    let mut data = json!({});
    for name in KEYS {
        let path = root.join(format!("{name}.json"));
        if path.try_exists()? {
            data[name] = serde_json::from_reader(std::io::BufReader::new(fs::File::open(path)?))?;
        } else if name != "profile" {
            data[name] = json!([]);
        }
    }
    Ok(data)
}
pub fn save(root: &Path, d: &Value) -> Result<Value> {
    let name = d["name"].as_str().ok_or("No data key")?;
    if !KEYS.contains(&name) {
        return Err("Invalid storage key".into());
    }
    let dest = root.join(format!("{name}.json"));
    let tmp = root.join(format!("{name}.pending"));
    let mut f = std::io::BufWriter::new(fs::File::create(&tmp)?);
    serde_json::to_writer(&mut f, &d["value"])?;
    f.flush()?;
    f.get_ref().sync_data()?;
    drop(f);
    fs::rename(tmp, dest)?;
    Ok(Value::Null)
}
fn esc(s: &Value) -> String {
    s.as_str()
        .unwrap_or("")
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
pub fn export(links: &Value) -> String {
    use std::fmt::Write;
    let mut html="<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<meta charset=\"utf-8\"><title>Cirra</title><h1>Bookmarks</h1><DL><p>\n".to_string();
    for l in links.as_array().into_iter().flatten() {
        let u = esc(&l["url"]);
        if u.starts_with("https://") || u.starts_with("http://") {
            let _ = writeln!(
                html,
                "<DT><A HREF=\"{}\" DATA-FOLDER=\"{}\" DATA-CATEGORY=\"{}\">{}</A>",
                u,
                esc(&l["group"]),
                esc(&l["category"]),
                esc(&l["name"])
            );
        }
    }
    html.push_str("</DL>");
    html
}
#[test]
fn export_escapes_titles() {
    let html = export(&json!([{"url":"https://example.org","name":"<hello>"},{"url":"file:///x"}]));
    assert!(html.contains("&lt;hello&gt;"));
    assert!(!html.contains("file:"))
}
