//! Local request/response worker. Only the trusted main process owns the pipe.
mod migrate;
mod policy;
mod records;
mod storage;
mod windows;
use serde_json::{json, Value};
use std::io::{self, BufRead, Write};
use std::path::PathBuf;
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

struct Core {
    root: PathBuf,
    source: Option<PathBuf>,
    profiles: Vec<(String, PathBuf)>,
}

impl Core {
    fn request(&mut self, r: &Value) -> Result<Value> {
        let d = &r["data"];
        Ok(match r["op"].as_str().unwrap_or_default() {
            "load" => {
                let mut data = storage::load(&self.root)?;
                data["vault"] = records::public(&data["vault"]);
                data
            }
            "vault" => records::handle(&self.root, d)?,
            "manifest" => records::manifest(std::path::Path::new(
                d.as_str().ok_or("Missing extension folder")?,
            ))?,
            "save" => storage::save(&self.root, d)?,
            "export" => storage::export(d).into(),
            "sleep" => policy::select(d),
            "discover" => {
                self.profiles = migrate::discover();
                json!(self
                    .profiles
                    .iter()
                    .map(|(name, _)| name)
                    .collect::<Vec<_>>())
            }
            "inspect" => {
                self.source = None;
                let p = if let Some(i) = d.as_u64() {
                    self.profiles
                        .get(i as usize)
                        .ok_or("Unknown profile")?
                        .1
                        .clone()
                } else {
                    PathBuf::from(d.as_str().ok_or("Select a profile folder")?)
                };
                let p = p.canonicalize()?;
                let info = migrate::inspect(&p)?;
                self.source = Some(p);
                info
            }
            "import" => migrate::apply(
                self.source.as_deref().ok_or("Choose a profile first")?,
                &self.root,
                d,
            )?,
            "register" => {
                windows::register(d.as_str().ok_or("No executable")?)?;
                Value::Bool(true)
            }
            _ => return Err("Unsupported command".into()),
        })
    }
}
fn main() -> Result<()> {
    let root = PathBuf::from(std::env::args_os().nth(1).ok_or("Profile required")?);
    let mut core = Core {
        root,
        source: None,
        profiles: vec![],
    };
    let mut out = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let line = line?;
        let result = serde_json::from_str::<Value>(&line)
            .map_err(Into::into)
            .and_then(|v| core.request(&v));
        let msg = match result {
            Ok(data) => json!({"data":data}),
            Err(e) => json!({"error":e.to_string()}),
        };
        serde_json::to_writer(&mut out, &msg)?;
        writeln!(out)?;
        out.flush()?;
    }
    Ok(())
}
