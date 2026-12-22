use crate::{json, Value};
// The host checks eligibility again immediately before removing a live view.
pub fn select(data: &Value) -> Value {
    let mut candidates: Vec<_> = data["tabs"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|v| v["protected"] == false)
        .collect();
    candidates.sort_by_key(|t| std::cmp::Reverse(t["age"].as_u64().unwrap_or(0)));
    let (limit, age) = match data["mode"].as_str() {
        Some("Maximum") => (2, 60_000),
        Some("Balanced") => (3, 600_000),
        _ => (usize::MAX, u64::MAX),
    };
    let excess = data["tabs"]
        .as_array()
        .map_or(0, Vec::len)
        .saturating_sub(limit);
    let manual = data["manual"] == true;
    json!(candidates
        .iter()
        .enumerate()
        .filter(|(i, t)| manual || *i < excess || t["age"].as_u64().unwrap_or(0) >= age)
        .map(|(_, t)| &t["id"])
        .collect::<Vec<_>>())
}
#[test]
fn protected_tabs_stay() {
    let mut d = json!({"mode":"Maximum","tabs":[{"id":"a","age":400,"protected":false},{"id":"b","age":500,"protected":true},{"id":"c","age":200,"protected":false}]});
    assert_eq!(select(&d), json!(["a"]));
    d["manual"] = true.into();
    assert_eq!(select(&d), json!(["a", "c"]));
    d["manual"] = false.into();
    d["mode"] = "Off".into();
    assert_eq!(select(&d), json!([]))
}
