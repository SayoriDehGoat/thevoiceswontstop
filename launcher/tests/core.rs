//! cargo test: the whole install path against a small web server on this PC. Nothing outside a temp folder is touched.
use launcher_core::install::{CANCELLED, fetch_manifest, install, launch, verify};
use launcher_core::manifest::{Manifest, Release, compare, valid_entrypoint, valid_version};
use launcher_core::store::{Config, DEFAULT_DISCORD_ID, Store, valid_discord_id};
use sha2::{Digest, Sha256};
use std::cmp::Ordering;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Cursor, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering as O};
use std::sync::{Arc, Mutex};

type Files = Arc<Mutex<HashMap<String, Vec<u8>>>>;

/// Serves files, with or without byte ranges. The first `drops` answers are cut off halfway.
fn server(drops: usize, ranges: bool) -> (String, Files) {
    let files: Files = Default::default();
    let (f, left) = (files.clone(), Arc::new(AtomicUsize::new(drops)));
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://127.0.0.1:{}/launcher/manifest.json", l.local_addr().unwrap().port());
    std::thread::spawn(move || {
        for s in l.incoming().flatten() {
            let (f, left) = (f.clone(), left.clone());
            std::thread::spawn(move || {
                let mut r = BufReader::new(s.try_clone().unwrap());
                let (mut first, mut from) = (String::new(), 0usize);
                r.read_line(&mut first).unwrap();
                loop {
                    let mut h = String::new();
                    if r.read_line(&mut h).unwrap_or(0) == 0 || h.trim().is_empty() {
                        break;
                    }
                    if ranges && let Some(v) = h.to_lowercase().strip_prefix("range: bytes=") {
                        from = v.trim().trim_end_matches('-').parse().unwrap();
                    }
                }
                let path = first.split(' ').nth(1).unwrap_or("").to_string();
                let Some(body) = f.lock().unwrap().get(&path).cloned() else {
                    let _ = (&s).write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                    return;
                };
                let body = &body[from..];
                let code = if from > 0 { "206 Partial Content" } else { "200 OK" };
                let _ = (&s).write_all(format!("HTTP/1.1 {code}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len()).as_bytes());
                let cut = path.contains("files") && left.fetch_update(O::SeqCst, O::SeqCst, |n| n.checked_sub(1)).is_ok();
                let _ = (&s).write_all(if cut { &body[..body.len() / 2] } else { body });
            });
        }
    });
    (base, files)
}
fn zip_of(list: &[(&str, &[u8])]) -> Vec<u8> {
    let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for (n, d) in list {
        z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap();
        z.write_all(d).unwrap();
    }
    z.finish().unwrap().into_inner()
}
fn release(version: &str, zip: &[u8], entry: &str, parts: usize, files: &Files) -> Release {
    let mut urls = vec![];
    for (i, c) in zip.chunks(zip.len().div_ceil(parts)).enumerate() {
        urls.push(format!("files/{version}/g.zip.{i:03}"));
        files.lock().unwrap().insert(format!("/launcher/files/{version}/g.zip.{i:03}"), c.to_vec());
    }
    Release { version: version.into(), title: "t".into(), date: "2026-12-13".into(), entrypoint: entry.into(), urls, size: zip.len() as u64, sha256: Sha256::digest(zip).iter().map(|b| format!("{b:02x}")).collect(), notes: vec!["n".into()] }
}
fn store(name: &str) -> Store {
    let p: PathBuf = std::env::temp_dir().join(format!("experimental-launcher-test-{}-{name}", std::process::id()));
    let _ = std::fs::remove_dir_all(&p);
    Store::at(p).unwrap()
}
fn go(s: &Store, r: &Release, base: &str) -> Result<(), String> {
    install(s, r, base, &AtomicBool::new(false), &mut |_, _, _| {})
}
fn check(s: &Store, v: &str) -> Vec<String> {
    verify(s, v, &AtomicBool::new(false), &mut |_, _, _| {}).unwrap()
}
fn leftovers(s: &Store) -> Vec<String> {
    std::fs::read_dir(s.versions()).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n.starts_with('.')).collect()
}

#[test]
fn names_and_order() {
    assert_eq!(compare("1.10.0", "1.9.0"), Ordering::Greater);
    assert_eq!(compare("2.0.0", "2.0.0-beta.1"), Ordering::Greater);
    assert_eq!(compare("1.0.0", "1.0.0"), Ordering::Equal);
    for v in ["1.0.0", "2.0.0-beta.1"] {
        assert!(valid_version(v));
    }
    for v in ["", "..", "../x", "1..0", "1/2", "1\\2", ".1", "1.", "C:", "1.0 "] {
        assert!(!valid_version(v), "{v}");
    }
    for e in ["Experimental.exe", "bin/experimental-core.exe"] {
        assert!(valid_entrypoint(e));
    }
    for e in ["../evil.exe", "/x.exe", "C:\\Windows\\System32\\cmd.exe", "C:x.exe", "run.bat", "a/../../b.exe", "x.exe:y.exe"] {
        assert!(!valid_entrypoint(e), "{e}");
    }
    assert!(valid_discord_id(DEFAULT_DISCORD_ID) && !valid_discord_id("12a") && !valid_discord_id(""));
}

#[test]
fn manifest_rules() {
    let hash = "AB".repeat(32);
    let m = |schema: u32, latest: &str, entry: &str| format!(r#"{{"schema":{schema},"latest_version":"{latest}","versions":[{{"version":"1.0.0","entrypoint":"{entry}","urls":["a"],"size":1,"sha256":"{hash}"}},{{"version":"2.0.0","entrypoint":"experimental-core.exe","urls":["a"],"size":1,"sha256":"{hash}","future":true}}]}}"#);
    let ok = Manifest::parse(&m(1, "2.0.0", "Experimental.exe")).unwrap();
    assert_eq!(ok.versions[0].version, "2.0.0");
    assert_eq!(ok.versions[0].sha256, hash.to_lowercase());
    assert!(Manifest::parse(&m(2, "2.0.0", "Experimental.exe")).unwrap_err().contains("newer launcher"));
    assert!(Manifest::parse(&m(1, "3.0.0", "Experimental.exe")).is_err());
    assert!(Manifest::parse(&m(1, "2.0.0", "../x.exe")).is_err());
    assert!(Manifest::parse("<html>").is_err());
    assert!(fetch_manifest("http://example.com/manifest.json").is_err(), "plain http is refused");
    store("builtin").offline_manifest();
}

#[test]
fn install_repair_and_migrate() {
    let (base, files) = server(2, true); // two dropped connections on the way
    let s = store("install");
    // noise, so the parts are big enough to be cut in the middle
    let data: Vec<u8> = (0..900_000u32).map(|i| (i.wrapping_mul(2_654_435_761) >> 13) as u8).collect();
    let v1 = release("1.0.0", &zip_of(&[("Experimental.exe", b"one"), ("resources/app.asar", &data)]), "Experimental.exe", 3, &files);
    let mut seen = 0;
    install(&s, &v1, &base, &AtomicBool::new(false), &mut |_, d, t| { assert!(d <= t); seen += 1; }).unwrap();
    assert!(seen > 3 && s.installed() == ["1.0.0"] && leftovers(&s).is_empty());
    assert_eq!(std::fs::read(s.version_dir("1.0.0").join("resources/app.asar")).unwrap(), data);
    assert!(check(&s, "1.0.0").is_empty());

    // damage, find it, repair it
    std::fs::write(s.version_dir("1.0.0").join("resources/app.asar"), b"broken").unwrap();
    std::fs::remove_file(s.version_dir("1.0.0").join("Experimental.exe")).unwrap();
    assert_eq!(check(&s, "1.0.0"), ["Experimental.exe", "resources/app.asar"]);
    assert!(launch(&s, "1.0.0", DEFAULT_DISCORD_ID).unwrap_err().contains("missing"));
    go(&s, &v1, &base).unwrap();
    assert!(check(&s, "1.0.0").is_empty());

    // the game is running (a file in use): nothing is replaced
    let used = std::fs::File::open(s.version_dir("1.0.0").join("Experimental.exe")).unwrap();
    assert!(go(&s, &v1, &base).unwrap_err().contains("still running"));
    drop(used);
    assert!(check(&s, "1.0.0").is_empty() && leftovers(&s).is_empty());

    // a different engine in 2.0.0: another entrypoint, and 1.0.0 stays next to it
    let v2 = release("2.0.0", &zip_of(&[("bin/experimental-core.exe", b"two")]), "bin/experimental-core.exe", 1, &files);
    go(&s, &v2, &base).unwrap();
    assert_eq!(s.installed(), ["2.0.0", "1.0.0"]);
    assert_eq!(s.record("2.0.0").unwrap().entrypoint, "bin/experimental-core.exe");
    let _ = std::fs::remove_dir_all(&s.root);
}

#[test]
fn dropped_connection_without_ranges() {
    let (base, files) = server(3, false);
    let s = store("noranges");
    let data: Vec<u8> = (0..900_000u32).map(|i| (i.wrapping_mul(2_654_435_761) >> 13) as u8).collect();
    let r = release("1.0.0", &zip_of(&[("Experimental.exe", &data)]), "Experimental.exe", 2, &files);
    go(&s, &r, &base).unwrap();
    assert_eq!(std::fs::read(s.version_dir("1.0.0").join("Experimental.exe")).unwrap(), data);
    let _ = std::fs::remove_dir_all(&s.root);
}

#[test]
fn bad_downloads_change_nothing() {
    let (base, files) = server(0, true);
    let s = store("bad");
    let good = release("1.0.0", &zip_of(&[("Experimental.exe", b"good")]), "Experimental.exe", 1, &files);
    go(&s, &good, &base).unwrap();
    let intact = |s: &Store| std::fs::read(s.version_dir("1.0.0").join("Experimental.exe")).unwrap() == b"good" && leftovers(s).is_empty();

    let mut wrong = good.clone();
    wrong.sha256 = "0".repeat(64);
    assert!(go(&s, &wrong, &base).unwrap_err().contains("SHA-256") && intact(&s));
    let mut short = good.clone();
    short.size -= 1;
    assert!(go(&s, &short, &base).unwrap_err().contains("bigger") && intact(&s));
    let mut gone = good.clone();
    gone.urls = vec!["files/none.zip".into()];
    assert!(go(&s, &gone, &base).unwrap_err().contains("404") && intact(&s));
    let mut plain = good.clone();
    plain.urls = vec!["http://example.com/g.zip".into()];
    assert!(go(&s, &plain, &base).unwrap_err().contains("address") && intact(&s));
    let sneaky = release("1.0.0", &zip_of(&[("Experimental.exe", b"x"), ("../../escaped.txt", b"x")]), "Experimental.exe", 1, &files);
    assert!(go(&s, &sneaky, &base).unwrap_err().contains("unsafe") && intact(&s));
    assert!(!s.root.join("escaped.txt").exists() && !s.root.parent().unwrap().join("escaped.txt").exists());
    let no_exe = release("1.0.0", &zip_of(&[("readme.txt", b"x")]), "Experimental.exe", 1, &files);
    assert!(go(&s, &no_exe, &base).is_err() && intact(&s));
    assert_eq!(install(&s, &good, &base, &AtomicBool::new(true), &mut |_, _, _| {}).unwrap_err(), CANCELLED);
    assert!(intact(&s));
    let _ = std::fs::remove_dir_all(&s.root);
}

#[test]
fn settings_lock_and_clean_up() {
    let s = store("settings");
    assert_eq!(s.config().discord_client_id, "1581591265093492840");
    let c = Config { discord_client_id: "123456789012345678".into(), selected: Some("1.0.0".into()), keep_open: true };
    s.save_config(&c).unwrap();
    assert_eq!(s.config(), c);
    std::fs::write(s.launcher().join("config.json"), r#"{"discord_client_id":"nope","selected":"../x"}"#).unwrap();
    assert_eq!(s.config(), Config::default());

    let lock = s.lock().expect("free");
    assert!(s.lock().is_none(), "a second launcher is kept out");
    // stopped in the middle of a repair: the old copy comes back, the rest goes
    std::fs::create_dir_all(s.versions().join(".old-1.0.0")).unwrap();
    std::fs::create_dir_all(s.versions().join(".new-1.0.0/x")).unwrap();
    std::fs::write(s.versions().join(".download-1.0.0.zip"), b"half").unwrap();
    s.clean_up();
    assert!(s.version_dir("1.0.0").exists() && leftovers(&s).is_empty());
    drop(lock);
    assert!(s.lock().is_some());
    let _ = std::fs::remove_dir_all(&s.root);
}
