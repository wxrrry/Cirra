//! Keep encrypted records off the renderer and out of the main process profile snapshot.
//! Only individual, explicitly selected ciphertexts are returned to Electron safeStorage.
use crate::{json, storage, Result, Value};
use std::path::Path;
pub fn public(entries: &Value) -> Value {
    json!(entries
        .as_array()
        .into_iter()
        .flatten()
        .map(|v| json!({"id":v["id"],"name":v["name"],"url":v["url"]}))
        .collect::<Vec<_>>())
}
pub fn handle(root: &Path, d: &Value) -> Result<Value> {
    let path = root.join("vault.json");
    let mut list = if path.try_exists()? {
        serde_json::from_slice::<Vec<Value>>(&std::fs::read(path)?)?
    } else {
        vec![]
    };
    match d["action"].as_str() {
        Some("copy") => {
            return Ok(list
                .iter()
                .find(|r| r["id"] == d["id"])
                .ok_or("Unknown record")?["secret"]
                .clone())
        }
        Some("delete") => list.retain(|r| r["id"] != d["id"]),
        Some("put") => {
            let item = &d["item"];
            if !["id", "name", "url", "secret"]
                .iter()
                .all(|k| item[k].is_string())
            {
                return Err("Invalid encrypted record".into());
            }
            list.push(json!({"id":item["id"],"name":item["name"],"url":item["url"],"secret":item["secret"]}));
        }
        _ => return Err("Unsupported vault operation".into()),
    }
    let v = json!({"name":"vault","value":list});
    storage::save(root, &v)?;
    Ok(public(&v["value"]))
}
pub fn manifest(folder: &Path) -> Result<Value> {
    let path = folder.join("manifest.json");
    if path.metadata()?.len() > 2_097_152 {
        return Err("Manifest too large".into());
    }
    let buf = std::fs::read(path)?;
    let manifest: Value =
        serde_json::from_slice(buf.strip_prefix(&[239, 187, 191]).unwrap_or(&buf))?;
    let name = manifest["name"].as_str().ok_or("Missing extension name")?;
    let mut permissions = std::collections::BTreeSet::new();
    for key in [
        "permissions",
        "host_permissions",
        "optional_permissions",
        "optional_host_permissions",
    ] {
        for item in manifest[key].as_array().into_iter().flatten() {
            if let Some(s) = item.as_str() {
                permissions.insert(s);
            }
        }
    }
    for c in manifest["content_scripts"].as_array().into_iter().flatten() {
        for value in c["matches"].as_array().into_iter().flatten() {
            if let Some(s) = value.as_str() {
                permissions.insert(s);
            }
        }
    }
    Ok(
        json!({"name":name,"permissions":permissions,"options":manifest.get("options_page").or_else(||manifest.pointer("/options_ui/page"))}),
    )
}
#[test]
fn metadata_omits_secret() {
    let data = json!([{"id":"test","name":"me","url":"https://example.net","secret":"ciphertext"}]);
    let info = public(&data);
    assert_eq!(info[0]["id"], "test");
    assert!(info[0].get("secret").is_none())
}
