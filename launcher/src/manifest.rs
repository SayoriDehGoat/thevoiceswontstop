//! manifest.json: which versions exist, where they are and what changed. See launcher/README.md for the format.
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::path::{Component, Path};

pub const SCHEMA: u32 = 1;
/// The manifest this launcher was built with, for a first start without internet.
pub const BUILT_IN: &str = include_str!("../manifest.json");

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Manifest {
    pub schema: u32,
    pub latest_version: String,
    pub versions: Vec<Release>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Release {
    pub version: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub date: String,
    /// The .exe to start, relative to the version's folder.
    pub entrypoint: String,
    /// The zip, in one or more parts that are joined in order. Relative addresses are next to the manifest.
    pub urls: Vec<String>,
    /// Size and SHA-256 of the whole zip.
    pub size: u64,
    pub sha256: String,
    #[serde(default)]
    pub notes: Vec<String>,
}

impl Manifest {
    pub fn parse(text: &str) -> Result<Manifest, String> {
        #[derive(Deserialize)]
        struct Head {
            schema: u32,
        }
        let head: Head = serde_json::from_str(text).map_err(|e| format!("The version list is damaged ({e})."))?;
        if head.schema != SCHEMA {
            return Err("The version list needs a newer launcher. Download it from thevoiceswontstop.dev.".into());
        }
        let mut m: Manifest = serde_json::from_str(text).map_err(|e| format!("The version list is damaged ({e})."))?;
        for r in &mut m.versions {
            r.sha256.make_ascii_lowercase();
            r.check()?;
        }
        if m.get(&m.latest_version).is_none() {
            return Err("The version list is damaged (its latest version is missing).".into());
        }
        m.versions.sort_by(|a, b| compare(&b.version, &a.version));
        Ok(m)
    }
    pub fn get(&self, version: &str) -> Option<&Release> {
        self.versions.iter().find(|r| r.version == version)
    }
}

impl Release {
    fn check(&self) -> Result<(), String> {
        let bad = |what: &str| Err(format!("The version list is damaged (version {:?}: {what}).", self.version));
        if !valid_version(&self.version) {
            return bad("bad name");
        }
        if !valid_entrypoint(&self.entrypoint) {
            return bad("bad entrypoint");
        }
        if self.sha256.len() != 64 || !self.sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
            return bad("bad SHA-256");
        }
        if self.urls.is_empty() || self.size == 0 {
            return bad("no download");
        }
        Ok(())
    }
}

/// Versions become folder names, so only plain characters.
pub fn valid_version(v: &str) -> bool {
    v.len() <= 32 && v.starts_with(|c: char| c.is_ascii_digit()) && !v.contains("..") && !v.ends_with('.') && v.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
}

/// An .exe inside the version's own folder.
pub fn valid_entrypoint(e: &str) -> bool {
    !e.contains(':') && e.to_ascii_lowercase().ends_with(".exe") && Path::new(e).components().all(|c| matches!(c, Component::Normal(_)))
}

/// 1.10.0 is newer than 1.9.0, and 2.0.0 is newer than 2.0.0-beta.1.
pub fn compare(a: &str, b: &str) -> Ordering {
    fn split(v: &str) -> (Vec<u64>, Option<Vec<u64>>) {
        let nums = |s: &str| s.split(|c: char| !c.is_ascii_digit()).filter_map(|n| n.parse().ok()).collect();
        match v.split_once('-') {
            Some((x, pre)) => (nums(x), Some(nums(pre))),
            None => (nums(v), None),
        }
    }
    let (x, y) = (split(a), split(b));
    x.0.cmp(&y.0).then_with(|| match (&x.1, &y.1) {
        (None, None) => Ordering::Equal,
        (None, _) => Ordering::Greater,
        (_, None) => Ordering::Less,
        (Some(p), Some(q)) => p.cmp(q),
    }).then_with(|| a.cmp(b))
}
