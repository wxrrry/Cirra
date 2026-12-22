use crate::Result;
use winreg::{enums::HKEY_CURRENT_USER, RegKey};
// Register a candidate for http(s). UserChoice remains exclusively Windows-controlled.
fn entries(exe: &str) -> Vec<(String, String, String)> {
    let client = r"Software\Clients\StartMenuInternet\Cirra";
    let caps = format!(r"{client}\Capabilities");
    let class = r"Software\Classes\Cirra.URL";
    let icon = format!(r#""{exe}",0"#);
    let mut items = Vec::new();
    let mut set =
        |k: &str, n: &str, v: &str| items.push((k.to_owned(), n.to_owned(), v.to_owned()));
    set(client, "", "Cirra");
    set(&format!(r"{client}\DefaultIcon"), "", &icon);
    set(
        &format!(r"{client}\shell\open\command"),
        "",
        &format!(r#""{exe}""#),
    );
    set(&caps, "ApplicationName", "Cirra");
    set(
        &caps,
        "ApplicationDescription",
        "Cirra atmospheric web browser",
    );
    set(&caps, "ApplicationIcon", &icon);
    for p in ["http", "https"] {
        set(&format!(r"{caps}\URLAssociations"), p, "Cirra.URL")
    }
    set(class, "", "URL:Cirra Web Protocol");
    set(class, "URL Protocol", "");
    set(&format!(r"{class}\DefaultIcon"), "", &icon);
    set(
        &format!(r"{class}\shell\open\command"),
        "",
        &format!(r#""{exe}" -- "%1""#),
    );
    set(r"Software\RegisteredApplications", "Cirra", &caps);
    items
}
pub fn register(exe: &str) -> Result<()> {
    if !std::path::Path::new(exe).is_file()
        || !exe.to_lowercase().ends_with(r"\cirra.exe")
        || exe.contains('"')
    {
        return Err("Run the packaged Cirra.exe".into());
    }
    let root = RegKey::predef(HKEY_CURRENT_USER);
    for (key, name, value) in entries(exe) {
        root.create_subkey(key)?.0.set_value(name, &value)?
    }
    Ok(())
}
#[test]
fn associations() {
    let keys = entries(r"C:\Program Files\Cirra\Cirra.exe");
    assert!(keys
        .iter()
        .any(|(_, _, s)| s == r#""C:\Program Files\Cirra\Cirra.exe" -- "%1""#));
    assert!(keys.iter().all(|(k, _, _)| !k.contains("UserChoice")));
    assert_eq!(keys.iter().filter(|(_, _, s)| s == "Cirra.URL").count(), 2)
}
