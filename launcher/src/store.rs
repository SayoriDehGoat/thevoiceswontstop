//! What is on this PC: settings, installed versions and the saved copy of the manifest.
//! Everything is under %APPDATA%\Experimental. The game's own saves are in that folder too and are never touched here.
use crate::manifest::{self, Manifest};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

pub const DEFAULT_DISCORD_ID: &str = "1581591265093492840";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Config {
    pub discord_client_id: String,
    /// None follows the latest release.
    pub selected: Option<String>,
    pub keep_open: bool,
}
impl Default for Config {
    fn default() -> Self {
        Config { discord_client_id: DEFAULT_DISCORD_ID.into(), selected: None, keep_open: false }
    }
}

/// Discord Application IDs are long whole numbers.
pub fn valid_discord_id(id: &str) -> bool {
    (15..=22).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_digit())
}

/// Written into every installed version as installed.json: what was put there, so it can be checked later.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Installed {
    pub version: String,
    pub entrypoint: String,
    pub files: BTreeMap<String, FileInfo>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct FileInfo {
    pub size: u64,
    pub sha256: String,
}
pub const RECORD: &str = "installed.json";

#[derive(Clone, Debug)]
pub struct Store {
    pub root: PathBuf,
}

impl Store {
    pub fn open() -> Result<Store, String> {
        let root = match std::env::var_os("EXPERIMENTAL_HOME") {
            Some(p) => PathBuf::from(p), // for tests
            None => PathBuf::from(std::env::var_os("APPDATA").ok_or("Windows didn't say where the AppData folder is.")?).join("Experimental"),
        };
        Store::at(root)
    }
    pub fn at(root: PathBuf) -> Result<Store, String> {
        let s = Store { root };
        for d in [s.versions(), s.launcher()] {
            fs::create_dir_all(&d).map_err(|e| format!("Couldn't create {}: {e}", d.display()))?;
        }
        Ok(s)
    }
    pub fn versions(&self) -> PathBuf {
        self.root.join("versions")
    }
    pub fn launcher(&self) -> PathBuf {
        self.root.join("launcher")
    }
    /// The folder of one version. Callers pass checked names only (see manifest::valid_version).
    pub fn version_dir(&self, version: &str) -> PathBuf {
        self.versions().join(version)
    }

    /// Held for as long as the launcher runs, so two launchers never write the same files.
    pub fn lock(&self) -> Option<fs::File> {
        let mut o = fs::OpenOptions::new();
        o.create(true).write(true).truncate(false);
        #[cfg(windows)]
        std::os::windows::fs::OpenOptionsExt::share_mode(&mut o, 0);
        o.open(self.launcher().join("lock")).ok()
    }

    /// Leftovers of an install that was cut short. Only call this while holding the lock.
    pub fn clean_up(&self) {
        let Ok(list) = fs::read_dir(self.versions()) else { return };
        for e in list.flatten() {
            let (name, path) = (e.file_name().to_string_lossy().into_owned(), e.path());
            if let Some(v) = name.strip_prefix(".old-") {
                // A repair moved the old copy aside and stopped before the new one was in place: put it back.
                if manifest::valid_version(v) && !self.version_dir(v).exists() && fs::rename(&path, self.version_dir(v)).is_ok() {
                    continue;
                }
                let _ = fs::remove_dir_all(&path);
            } else if name.starts_with(".new-") {
                let _ = fs::remove_dir_all(&path);
            } else if name.starts_with(".download-") {
                let _ = fs::remove_file(&path);
            }
        }
    }

    pub fn config(&self) -> Config {
        let mut c: Config = read_json(&self.launcher().join("config.json")).unwrap_or_default();
        if !valid_discord_id(&c.discord_client_id) {
            c.discord_client_id = DEFAULT_DISCORD_ID.into();
        }
        if c.selected.as_deref().is_some_and(|v| !manifest::valid_version(v)) {
            c.selected = None;
        }
        c
    }
    pub fn save_config(&self, c: &Config) -> Result<(), String> {
        write_json(&self.launcher().join("config.json"), c)
    }

    /// The newest manifest we know without internet: the last one downloaded, or the one built in.
    pub fn offline_manifest(&self) -> Manifest {
        fs::read_to_string(self.launcher().join("manifest.json")).ok().and_then(|t| Manifest::parse(&t).ok())
            .unwrap_or_else(|| Manifest::parse(manifest::BUILT_IN).expect("launcher/manifest.json is valid"))
    }
    pub fn save_manifest(&self, text: &str) {
        let _ = write_file(&self.launcher().join("manifest.json"), text.as_bytes());
    }

    pub fn record(&self, version: &str) -> Option<Installed> {
        let r: Installed = read_json(&self.version_dir(version).join(RECORD))?;
        (r.version == version && manifest::valid_entrypoint(&r.entrypoint)).then_some(r)
    }
    /// Installed versions, newest first.
    pub fn installed(&self) -> Vec<String> {
        let mut out: Vec<String> = fs::read_dir(self.versions()).into_iter().flatten().flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|v| manifest::valid_version(v) && self.record(v).is_some()).collect();
        out.sort_by(|a, b| manifest::compare(b, a));
        out
    }
}

fn read_json<T: DeserializeOwned>(path: &Path) -> Option<T> {
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}
pub fn write_json<T: Serialize>(path: &Path, v: &T) -> Result<(), String> {
    write_file(path, &serde_json::to_vec_pretty(v).map_err(|e| e.to_string())?)
}
/// Never leaves a half-written file behind.
fn write_file(path: &Path, data: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension("tmp");
    let go = || -> std::io::Result<()> {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(data)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, path)
    };
    go().map_err(|e| format!("Couldn't write {}: {e}", path.display()))
}
