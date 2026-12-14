//! Download, check, unpack, repair and start a version.
use crate::manifest::{Manifest, Release};
use crate::store::{FileInfo, Installed, RECORD, Store, write_json};
use reqwest::Url;
use reqwest::blocking::Client;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::Path;
use std::process::{Child, Command};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

pub const MANIFEST_URL: &str = "https://thevoiceswontstop.dev/launcher/manifest.json";
pub const CANCELLED: &str = "Cancelled.";

/// Called with a label, how much is done and the total.
pub type Progress<'a> = &'a mut dyn FnMut(&str, u64, u64);

pub fn manifest_url() -> String {
    std::env::var("EXPERIMENTAL_MANIFEST_URL").unwrap_or_else(|_| MANIFEST_URL.into())
}
/// Plain http is only for a test server on this PC.
fn allowed(url: &Url) -> bool {
    url.scheme() == "https" || url.scheme() == "http" && matches!(url.host_str(), Some("localhost" | "127.0.0.1"))
}
fn client(seconds: u64) -> Result<Client, String> {
    Client::builder()
        .user_agent(concat!("experimental-launcher/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(seconds)) // per read, not for the whole download
        .redirect(reqwest::redirect::Policy::custom(|a| if a.previous().len() > 5 { a.error("too many redirects") } else if allowed(a.url()) { a.follow() } else { a.stop() }))
        .build().map_err(|e| format!("Couldn't start a connection: {e}"))
}
fn net_error(e: &dyn std::error::Error) -> String {
    let mut root = e;
    while let Some(s) = root.source() {
        root = s;
    }
    format!("Couldn't reach the download server. Check your internet connection. ({root})")
}

/// Returns the manifest and its text, so the text can be kept for offline use.
pub fn fetch_manifest(url: &str) -> Result<(Manifest, String), String> {
    let url = Url::parse(url).ok().filter(allowed).ok_or("The version list has a bad address.")?;
    let r = client(8)?.get(url).send().map_err(|e| net_error(&e))?;
    if !r.status().is_success() {
        return Err(format!("The version list isn't on the server yet ({}).", r.status().as_u16()));
    }
    let mut text = String::new();
    r.take(4 << 20).read_to_string(&mut text).map_err(|e| net_error(&e))?;
    Ok((Manifest::parse(&text)?, text))
}

fn hex(d: impl AsRef<[u8]>) -> String {
    d.as_ref().iter().map(|b| format!("{b:02x}")).collect()
}
fn stop(cancel: &AtomicBool) -> Result<(), String> {
    if cancel.load(Ordering::Relaxed) { Err(CANCELLED.into()) } else { Ok(()) }
}
fn disk(what: &str, path: &Path, e: std::io::Error) -> String {
    format!("Couldn't {what} {}: {e}", path.display())
}

/// Downloads a version, checks it, unpacks it next to the others and only then puts it in place.
/// If anything goes wrong, whatever was installed before is still there.
pub fn install(store: &Store, release: &Release, base: &str, cancel: &AtomicBool, progress: Progress) -> Result<(), String> {
    let v = &release.version;
    let (zip, new, old, dir) = (store.versions().join(format!(".download-{v}.zip")), store.versions().join(format!(".new-{v}")), store.versions().join(format!(".old-{v}")), store.version_dir(v));
    let result = (|| {
        download(release, base, &zip, cancel, progress)?;
        if new.exists() {
            fs::remove_dir_all(&new).map_err(|e| disk("clear", &new, e))?;
        }
        let files = unpack(&zip, &new, cancel, progress)?;
        if !new.join(&release.entrypoint).is_file() {
            return Err(format!("The download has no {}. Please report this.", release.entrypoint));
        }
        write_json(&new.join(RECORD), &Installed { version: v.clone(), entrypoint: release.entrypoint.clone(), files })?;
        if old.exists() {
            fs::remove_dir_all(&old).map_err(|e| disk("clear", &old, e))?;
        }
        if dir.exists() {
            fs::rename(&dir, &old).map_err(|_| "The game is still running. Close it and try again.".to_string())?;
        }
        fs::rename(&new, &dir).map_err(|e| {
            let _ = fs::rename(&old, &dir);
            disk("finish installing", &dir, e)
        })
    })();
    let _ = fs::remove_file(&zip);
    let _ = fs::remove_dir_all(&new);
    if dir.exists() {
        let _ = fs::remove_dir_all(&old);
    }
    result
}

fn download(release: &Release, base: &str, to: &Path, cancel: &AtomicBool, progress: Progress) -> Result<(), String> {
    let base = Url::parse(base).map_err(|_| "The version list has a bad address.")?;
    let client = client(30)?;
    let mut out = BufWriter::new(File::create(to).map_err(|e| disk("create", to, e))?);
    let (mut sha, mut done, mut buf) = (Sha256::new(), 0u64, vec![0u8; 256 * 1024]);
    progress("Downloading", 0, release.size);
    for u in &release.urls {
        let url = base.join(u).ok().filter(allowed).ok_or("The version list has a bad download address.")?;
        let start = done;
        let mut tries = 0;
        'part: loop {
            stop(cancel)?;
            // A dropped connection continues where it stopped. A server that can't do that (Cloudflare Pages)
            // sends the part from its beginning, and the bytes we already have are skipped.
            let mut req = client.get(url.clone());
            if done > start {
                req = req.header("Range", format!("bytes={}-", done - start));
            }
            let failed = match req.send() {
                Ok(mut r) if r.status().is_success() => {
                    let mut skip = if r.status().as_u16() == 206 { 0 } else { done - start };
                    loop {
                        stop(cancel)?;
                        match r.read(&mut buf) {
                            Ok(0) => break 'part,
                            Ok(n) => {
                                let have = skip.min(n as u64);
                                skip -= have;
                                let fresh = &buf[have as usize..n];
                                done += fresh.len() as u64;
                                if done > release.size {
                                    return Err("The download is bigger than it should be, so it was thrown away.".into());
                                }
                                sha.update(fresh);
                                out.write_all(fresh).map_err(|e| disk("write", to, e))?;
                                progress("Downloading", done, release.size);
                            }
                            Err(e) => break net_error(&e),
                        }
                    }
                }
                Ok(r) if r.status().is_client_error() => return Err(format!("Version {} isn't on the download server ({}).", release.version, r.status().as_u16())),
                Ok(r) => format!("The download server has a problem ({}).", r.status().as_u16()),
                Err(e) => net_error(&e),
            };
            tries += 1;
            if tries >= 4 {
                return Err(failed);
            }
            std::thread::sleep(Duration::from_millis(700 * tries));
        }
    }
    out.into_inner().map_err(|e| disk("write", to, e.into_error()))?.sync_all().map_err(|e| disk("write", to, e))?;
    if done != release.size || hex(sha.finalize()) != release.sha256 {
        return Err("The download is damaged (its SHA-256 doesn't match), so nothing was installed. Try again.".into());
    }
    Ok(())
}

fn unpack(zip: &Path, to: &Path, cancel: &AtomicBool, progress: Progress) -> Result<BTreeMap<String, FileInfo>, String> {
    let broken = |e: &dyn std::fmt::Display| format!("The downloaded zip can't be opened: {e}");
    let mut z = zip::ZipArchive::new(BufReader::new(File::open(zip).map_err(|e| disk("open", zip, e))?)).map_err(|e| broken(&e))?;
    let (total, mut files, mut buf) = (z.len() as u64, BTreeMap::new(), vec![0u8; 256 * 1024]);
    fs::create_dir_all(to).map_err(|e| disk("create", to, e))?;
    for i in 0..z.len() {
        stop(cancel)?;
        progress("Unpacking", i as u64, total);
        let mut f = z.by_index(i).map_err(|e| broken(&e))?;
        // enclosed_name refuses names that would leave the folder
        let rel = f.enclosed_name().ok_or_else(|| broken(&"it contains an unsafe file name"))?;
        let path = to.join(&rel);
        if f.is_dir() {
            fs::create_dir_all(&path).map_err(|e| disk("create", &path, e))?;
            continue;
        }
        if let Some(p) = path.parent() {
            fs::create_dir_all(p).map_err(|e| disk("create", p, e))?;
        }
        let mut out = File::create(&path).map_err(|e| disk("create", &path, e))?;
        let (mut sha, mut size) = (Sha256::new(), 0u64);
        loop {
            let n = f.read(&mut buf).map_err(|e| broken(&e))?;
            if n == 0 {
                break;
            }
            sha.update(&buf[..n]);
            size += n as u64;
            out.write_all(&buf[..n]).map_err(|e| disk("write", &path, e))?;
        }
        files.insert(rel.to_string_lossy().replace('\\', "/"), FileInfo { size, sha256: hex(sha.finalize()) });
    }
    Ok(files)
}

/// Compares every installed file with what was installed. Returns the missing or changed ones.
pub fn verify(store: &Store, version: &str, cancel: &AtomicBool, progress: Progress) -> Result<Vec<String>, String> {
    let Some(rec) = store.record(version) else { return Ok(vec![RECORD.into()]) };
    let (dir, mut bad, mut done, mut buf) = (store.version_dir(version), Vec::new(), 0u64, vec![0u8; 256 * 1024]);
    let total: u64 = rec.files.values().map(|f| f.size).sum();
    for (name, want) in &rec.files {
        stop(cancel)?;
        progress("Checking files", done, total);
        let same = (|| -> std::io::Result<bool> {
            let mut f = File::open(dir.join(name))?;
            if f.metadata()?.len() != want.size {
                return Ok(false);
            }
            let mut sha = Sha256::new();
            loop {
                let n = f.read(&mut buf)?;
                if n == 0 {
                    return Ok(hex(sha.finalize()) == want.sha256);
                }
                sha.update(&buf[..n]);
            }
        })();
        if !same.unwrap_or(false) {
            bad.push(name.clone());
        }
        done += want.size;
    }
    Ok(bad)
}

/// Starts an installed version. The game reads its Discord Application ID from DISCORD_CLIENT_ID.
pub fn launch(store: &Store, version: &str, discord_id: &str) -> Result<Child, String> {
    let rec = store.record(version).ok_or_else(|| format!("Version {version} isn't installed."))?;
    let dir = store.version_dir(version);
    let exe = dir.join(&rec.entrypoint);
    if !exe.is_file() {
        return Err(format!("{} is missing. Use Verify and repair in Settings.", rec.entrypoint));
    }
    Command::new(&exe).current_dir(&dir).env("DISCORD_CLIENT_ID", discord_id).env("EXPERIMENTAL_LAUNCHER", env!("CARGO_PKG_VERSION")).env_remove("ELECTRON_RUN_AS_NODE")
        .spawn().map_err(|e| format!("Windows couldn't start {}: {e}", rec.entrypoint))
}
