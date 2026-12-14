//! The launcher's window. Everything slow runs on another thread and reports back through a channel.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use eframe::egui::{self, Align2, Color32, CornerRadius, FontId, Pos2, Rect, RichText, Sense, Stroke, StrokeKind, Vec2, pos2, vec2};
use launcher_core::install::{self, CANCELLED};
use launcher_core::manifest::Manifest;
use launcher_core::store::{Config, DEFAULT_DISCORD_ID, Store, valid_discord_id};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::Duration;

const BG: Color32 = Color32::from_rgb(0x1d, 0x1d, 0x21);
const SIDE: Color32 = Color32::from_rgb(0x14, 0x14, 0x17);
const BAR: Color32 = Color32::from_rgb(0x26, 0x26, 0x2c);
const CARD: Color32 = Color32::from_rgb(0x2a, 0x2a, 0x31);
const EDGE: Color32 = Color32::from_rgb(0x0b, 0x0b, 0x0f);
const TEXT: Color32 = Color32::from_rgb(0xe7, 0xe7, 0xee);
const DIM: Color32 = Color32::from_rgb(0xa2, 0xa2, 0xb2);
const GOLD: Color32 = Color32::from_rgb(0xff, 0xd8, 0x4a);
const GREEN: Color32 = Color32::from_rgb(0x3a, 0x85, 0x27);
const RED: Color32 = Color32::from_rgb(0xff, 0x8a, 0x98);

enum Msg {
    Manifest(Result<(Manifest, String), String>),
    Progress(String, u64, u64),
    /// Files checked: the ones that need repair.
    Checked(String, Vec<String>),
    Installed(String, bool),
    Launched,
    Failed(String),
}
struct Busy {
    label: String,
    done: u64,
    total: u64,
    cancel: Arc<AtomicBool>,
}
#[derive(PartialEq, Clone, Copy)]
enum Tab {
    Play,
    Settings,
}
#[derive(PartialEq, Clone, Copy)]
enum Act {
    Play,
    Install,
    Update,
}

struct Launcher {
    store: Store,
    _lock: Option<std::fs::File>,
    config: Config,
    manifest: Manifest,
    checking: bool,
    offline: bool,
    installed: Vec<String>,
    tab: Tab,
    busy: Option<Busy>,
    status: String,
    failed: bool,
    discord_text: String,
    tx: Sender<Msg>,
    rx: Receiver<Msg>,
    banner: egui::TextureHandle,
    icon: egui::TextureHandle,
    blocked: Option<String>,
}

impl Launcher {
    fn new(cc: &eframe::CreationContext, store: Store) -> Self {
        style(&cc.egui_ctx);
        let lock = store.lock();
        let blocked = lock.is_none().then(|| "The launcher is already open.".to_string());
        if lock.is_some() {
            store.clean_up();
        }
        let (tx, rx) = channel();
        let config = store.config();
        let mut me = Launcher {
            manifest: store.offline_manifest(),
            installed: store.installed(),
            discord_text: config.discord_client_id.clone(),
            banner: picture(&cc.egui_ctx, "banner", include_bytes!("../assets/banner.png")),
            icon: picture(&cc.egui_ctx, "icon", include_bytes!("../assets/icon.png")),
            store, _lock: lock, config, checking: false, offline: false, tab: Tab::Play, busy: None, status: String::new(), failed: false, tx, rx, blocked,
        };
        if me.blocked.is_none() {
            me.check(&cc.egui_ctx);
        }
        me
    }

    // ---------------------------------------------------------------- work
    fn spawn(&self, ctx: &egui::Context, work: impl FnOnce(&Store, &dyn Fn(Msg)) + Send + 'static) {
        let (tx, ctx, store) = (self.tx.clone(), ctx.clone(), self.store.clone());
        std::thread::spawn(move || {
            work(&store, &move |m| {
                let _ = tx.send(m);
                ctx.request_repaint();
            })
        });
    }
    fn check(&mut self, ctx: &egui::Context) {
        self.checking = true;
        self.spawn(ctx, |_, send| send(Msg::Manifest(install::fetch_manifest(&install::manifest_url()))));
    }
    fn start_busy(&mut self, label: &str) -> Arc<AtomicBool> {
        let cancel = Arc::new(AtomicBool::new(false));
        self.busy = Some(Busy { label: label.into(), done: 0, total: 0, cancel: cancel.clone() });
        self.say("", false);
        cancel
    }
    fn say(&mut self, text: &str, failed: bool) {
        self.status = text.into();
        self.failed = failed;
    }
    fn install(&mut self, ctx: &egui::Context, version: &str, then_play: bool) {
        let Some(release) = self.manifest.get(version).cloned() else {
            self.say(&format!("Version {version} isn't on the download server any more."), true);
            return;
        };
        let cancel = self.start_busy("Connecting");
        self.spawn(ctx, move |store, send| {
            let mut last = std::time::Instant::now();
            let r = install::install(store, &release, &install::manifest_url(), &cancel, &mut |l, d, t| {
                if d == 0 || d == t || last.elapsed() > Duration::from_millis(50) {
                    last = std::time::Instant::now();
                    send(Msg::Progress(l.into(), d, t));
                }
            });
            send(match r {
                Ok(()) => Msg::Installed(release.version, then_play),
                Err(e) => Msg::Failed(e),
            });
        });
    }
    fn verify(&mut self, ctx: &egui::Context, version: &str) {
        let (cancel, v) = (self.start_busy("Checking files"), version.to_string());
        self.spawn(ctx, move |store, send| {
            send(match install::verify(store, &v, &cancel, &mut |l, d, t| send(Msg::Progress(l.into(), d, t))) {
                Ok(bad) => Msg::Checked(v.clone(), bad),
                Err(e) => Msg::Failed(e),
            });
        });
    }
    fn play(&mut self, ctx: &egui::Context, version: &str) {
        self.start_busy("Starting the game");
        let (v, id) = (version.to_string(), self.config.discord_client_id.clone());
        self.spawn(ctx, move |store, send| {
            send(match install::launch(store, &v, &id) {
                Ok(mut child) => {
                    // A game that can't run usually stops at once: say so instead of vanishing.
                    std::thread::sleep(Duration::from_millis(1500));
                    match child.try_wait() {
                        Ok(Some(code)) if !code.success() => Msg::Failed(format!("The game closed right away ({code}). Try Verify and repair in Settings.")),
                        _ => Msg::Launched,
                    }
                }
                Err(e) => Msg::Failed(e),
            });
        });
    }
    fn receive(&mut self, ctx: &egui::Context) {
        while let Ok(m) = self.rx.try_recv() {
            match m {
                Msg::Manifest(r) => {
                    self.checking = false;
                    match r {
                        Ok((m, text)) => {
                            self.store.save_manifest(&text);
                            self.manifest = m;
                            self.offline = false;
                        }
                        Err(e) => {
                            self.offline = true;
                            if self.busy.is_none() && self.status.is_empty() {
                                let text = if self.installed.is_empty() { e } else { "No connection to the update server. You can still play.".into() };
                                self.say(&text, false);
                            }
                        }
                    }
                }
                Msg::Progress(label, done, total) => {
                    if let Some(b) = &mut self.busy {
                        (b.label, b.done, b.total) = (label, done, total);
                    }
                }
                Msg::Checked(v, bad) => {
                    self.busy = None;
                    if bad.is_empty() {
                        self.say(&format!("Version {v}: every file is fine."), false);
                    } else if self.manifest.get(&v).is_some() {
                        self.install(ctx, &v, false);
                    } else {
                        self.say(&format!("{} damaged files, but version {v} isn't on the download server any more.", bad.len()), true);
                    }
                }
                Msg::Installed(v, then_play) => {
                    self.busy = None;
                    self.installed = self.store.installed();
                    self.say(&format!("Version {v} is installed."), false);
                    if then_play {
                        self.play(ctx, &v);
                    }
                }
                Msg::Launched => {
                    self.busy = None;
                    self.say("The game is running.", false);
                    if !self.config.keep_open {
                        ctx.send_viewport_cmd(egui::ViewportCommand::Close);
                    }
                }
                Msg::Failed(e) => {
                    self.busy = None;
                    self.installed = self.store.installed();
                    let cancelled = e == CANCELLED;
                    self.say(&e, !cancelled);
                }
            }
        }
    }
    fn save(&mut self) {
        if let Err(e) = self.store.save_config(&self.config) {
            self.say(&e, true);
        }
    }
    fn has(&self, v: &str) -> bool {
        self.installed.iter().any(|i| i == v)
    }
    /// Which version the big button is about, and what pressing it does.
    fn plan(&self) -> (String, Act) {
        if let Some(v) = &self.config.selected
            && (self.has(v) || self.manifest.get(v).is_some())
        {
            return (v.clone(), if self.has(v) { Act::Play } else { Act::Install });
        }
        let latest = self.manifest.latest_version.clone();
        match self.installed.first() {
            _ if self.has(&latest) => (latest, Act::Play),
            Some(v) if self.offline => (v.clone(), Act::Play), // no internet: play what is here
            Some(_) => (latest, Act::Update),
            None => (latest, Act::Install),
        }
    }

    // ---------------------------------------------------------------- drawing
    fn sidebar(&mut self, ui: &mut egui::Ui) {
        ui.add_space(18.0);
        ui.vertical_centered(|ui| {
            ui.add(egui::Image::new((self.icon.id(), vec2(88.0, 88.0))));
            ui.add_space(8.0);
            ui.label(RichText::new("Experimental").size(17.0).strong().color(TEXT));
            ui.label(RichText::new(concat!("Launcher ", env!("CARGO_PKG_VERSION"))).size(12.0).color(DIM));
        });
        ui.add_space(22.0);
        for (t, name) in [(Tab::Play, "Play"), (Tab::Settings, "Settings")] {
            let (r, resp) = ui.allocate_exact_size(vec2(ui.available_width(), 42.0), Sense::click());
            let on = self.tab == t;
            resp.widget_info(|| egui::WidgetInfo::selected(egui::Role::Button, true, on, name));
            if on || resp.hovered() || resp.has_focus() {
                ui.painter().rect_filled(r, 0, if on { BG } else { Color32::from_rgb(0x1b, 0x1b, 0x1f) });
            }
            if on {
                ui.painter().rect_filled(Rect::from_min_size(r.min, vec2(4.0, r.height())), 0, GREEN);
            }
            ui.painter().text(pos2(r.left() + 22.0, r.center().y), Align2::LEFT_CENTER, name, FontId::proportional(16.0), if on { TEXT } else { DIM });
            if resp.clicked() {
                self.tab = t;
            }
        }
    }

    fn bottom_bar(&mut self, ui: &mut egui::Ui) {
        let (version, act) = self.plan();
        let r = ui.max_rect();
        ui.painter().rect_filled(Rect::from_min_size(r.min, vec2(r.width(), 3.0)), 0, EDGE);
        if let Some(b) = &self.busy
            && b.total > 0
        {
            let part = (b.done as f32 / b.total as f32).clamp(0.0, 1.0);
            ui.painter().rect_filled(Rect::from_min_size(r.min, vec2(r.width() * part, 6.0)), 0, Color32::from_rgb(0x6c, 0xc3, 0x49));
        }

        // left: version
        let left = Rect::from_min_max(r.min + vec2(20.0, 20.0), pos2(r.center().x - 130.0, r.bottom() - 10.0));
        ui.scope_builder(egui::UiBuilder::new().max_rect(left), |ui| {
            ui.add_enabled_ui(self.busy.is_none() && self.blocked.is_none(), |ui| {
                let was = self.config.selected.clone();
                let name = |s: &Option<String>| match s {
                    None => format!("Latest release ({})", self.manifest.latest_version),
                    Some(v) => v.clone(),
                };
                let mut all: Vec<String> = self.manifest.versions.iter().map(|r| r.version.clone()).collect();
                all.extend(self.installed.iter().filter(|v| self.manifest.get(v).is_none()).cloned());
                all.sort_by(|a, b| launcher_core::manifest::compare(b, a));
                egui::ComboBox::from_id_salt("version").width(left.width().min(250.0)).selected_text(RichText::new(name(&was)).size(15.0)).show_ui(ui, |ui| {
                    ui.selectable_value(&mut self.config.selected, None, name(&None));
                    for v in all {
                        let label = if self.installed.contains(&v) { v.clone() } else { format!("{v}  (not installed)") };
                        ui.selectable_value(&mut self.config.selected, Some(v), label);
                    }
                }).response.on_hover_text("Version to play");
                if was != self.config.selected {
                    self.save();
                    self.say("", false);
                }
            });
            ui.add_space(3.0);
            let line = if self.checking { "Checking for updates...".into() } else if self.offline { "Offline".into() } else {
                match act {
                    Act::Update => format!("Update available: {} to {version}", self.installed.first().map(String::as_str).unwrap_or("")),
                    Act::Install => "Not installed".to_string(),
                    Act::Play if version == self.manifest.latest_version => "Up to date".into(),
                    Act::Play => format!("{} is the latest", self.manifest.latest_version),
                }
            };
            ui.label(RichText::new(line).size(13.0).color(if act == Act::Update && !self.checking { GOLD } else { DIM }));
        });

        // middle: the big button
        let (word, sub) = match (&self.busy, act) {
            (Some(b), _) if b.total > 0 => (format!("{}%", b.done * 100 / b.total), b.label.clone()),
            (Some(b), _) => ("...".into(), b.label.clone()),
            (None, Act::Play) => ("PLAY".into(), version.clone()),
            (None, Act::Install) => ("INSTALL".into(), version.clone()),
            (None, Act::Update) => ("UPDATE".into(), version.clone()),
        };
        let b = Rect::from_center_size(pos2(r.center().x, r.center().y - 4.0), vec2(230.0, 62.0));
        if big_button(ui, b, &word, &sub, self.busy.is_none() && self.blocked.is_none()) {
            match act {
                Act::Play => self.play(ui.ctx(), &version),
                _ => self.install(ui.ctx(), &version, true),
            }
        }

        // right: what is going on
        let right = Rect::from_min_max(pos2(b.right() + 18.0, r.top() + 14.0), r.max - vec2(16.0, 8.0));
        ui.scope_builder(egui::UiBuilder::new().max_rect(right).layout(egui::Layout::top_down(egui::Align::Min)), |ui| {
            ui.spacing_mut().item_spacing.y = 4.0;
            if let Some(b) = &self.busy {
                let t = if b.label == "Downloading" { format!("{:.1} of {:.1} MB", b.done as f64 / 1048576.0, b.total as f64 / 1048576.0) } else { b.label.clone() };
                ui.label(RichText::new(t).size(13.0).color(TEXT));
                if b.label != "Starting the game" && ui.button("Cancel").clicked() {
                    b.cancel.store(true, Ordering::Relaxed);
                }
            } else if let Some(t) = self.blocked.clone() {
                ui.label(RichText::new(t).size(13.0).color(RED));
            } else {
                // The button comes first, so a long message can never push it out of the window.
                if self.offline && !self.checking && ui.button("Check again").clicked() {
                    self.say("", false);
                    self.check(ui.ctx());
                }
                let room = (right.bottom() - ui.cursor().top()).max(20.0);
                egui::ScrollArea::vertical().max_height(room).show(ui, |ui| ui.label(RichText::new(&self.status).size(13.0).color(if self.failed { RED } else { DIM })));
            }
        });
    }

    fn play_page(&mut self, ui: &mut egui::Ui) {
        let area = ui.max_rect();
        // Banner: a real world from the game, cropped to fill, never stretched.
        let hero = Rect::from_min_size(area.min, vec2(area.width(), (area.height() * 0.46).clamp(150.0, 260.0)));
        let size = self.banner.resolution_vec2();
        let want = hero.width() / hero.height();
        let uv = if want > size.x / size.y {
            Rect::from_min_max(pos2(0.0, 0.0), pos2(1.0, size.x / want / size.y))
        } else {
            let w = size.y * want / size.x;
            Rect::from_min_max(pos2(0.5 - w / 2.0, 0.0), pos2(0.5 + w / 2.0, 1.0))
        };
        ui.painter().image(self.banner.id(), hero, uv, Color32::WHITE);
        ui.painter().rect_filled(hero, 0, Color32::from_black_alpha(70));
        pixel_title(ui.painter(), hero.center() - vec2(0.0, 4.0), (hero.width() / 110.0).floor().clamp(4.0, 8.0), "EXPERIMENTAL");
        ui.painter().rect_filled(Rect::from_min_size(hero.left_bottom(), vec2(hero.width(), 3.0)), 0, EDGE);

        let notes = Rect::from_min_max(hero.left_bottom() + vec2(22.0, 16.0), area.max - vec2(10.0, 0.0));
        ui.scope_builder(egui::UiBuilder::new().max_rect(notes), |ui| {
            ui.label(RichText::new("Patch notes").size(19.0).strong().color(TEXT));
            ui.add_space(4.0);
            egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
                for r in &self.manifest.versions {
                    egui::Frame::new().fill(CARD).inner_margin(14).stroke(Stroke::new(1.0, EDGE)).show(ui, |ui| {
                        ui.set_width(ui.available_width() - 12.0);
                        ui.horizontal_wrapped(|ui| {
                            ui.label(RichText::new(&r.version).size(16.0).strong().color(GOLD));
                            ui.label(RichText::new(&r.title).size(16.0).color(TEXT));
                            ui.label(RichText::new(&r.date).size(12.5).color(DIM));
                        });
                        for n in &r.notes {
                            ui.horizontal_top(|ui| {
                                let (dot, _) = ui.allocate_exact_size(vec2(8.0, 18.0), Sense::hover());
                                ui.painter().rect_filled(Rect::from_center_size(dot.center(), vec2(4.0, 4.0)), 0, GREEN);
                                ui.add(egui::Label::new(RichText::new(n).size(14.0).color(TEXT)).wrap());
                            });
                        }
                    });
                    ui.add_space(8.0);
                }
            });
        });
    }

    fn settings_page(&mut self, ui: &mut egui::Ui) {
        let free = self.busy.is_none() && self.blocked.is_none();
        egui::Frame::new().inner_margin(egui::Margin::symmetric(24, 20)).show(ui, |ui| {
            egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
                heading(ui, "Installed versions");
                if self.installed.is_empty() {
                    ui.label(RichText::new("None yet. Press Install below.").color(DIM));
                }
                let (mut check, mut open) = (None, None);
                for v in &self.installed {
                    ui.horizontal(|ui| {
                        let (r, _) = ui.allocate_exact_size(vec2(80.0, 28.0), Sense::hover());
                        ui.painter().text(r.left_center(), Align2::LEFT_CENTER, v, FontId::proportional(15.0), TEXT);
                        if ui.add_enabled(free, egui::Button::new("Verify and repair")).clicked() {
                            check = Some(v.clone());
                        }
                        if ui.button("Open folder").clicked() {
                            open = Some(self.store.version_dir(v));
                        }
                    });
                }
                if let Some(v) = check {
                    self.verify(ui.ctx(), &v);
                }
                if let Some(p) = open {
                    let _ = std::process::Command::new("explorer").arg(p).spawn();
                }
                ui.label(RichText::new("Repair checks every file and downloads the version again if any are damaged. Your worlds are kept somewhere else and aren't affected.").size(13.0).color(DIM));

                ui.add_space(18.0);
                heading(ui, "Discord");
                ui.horizontal(|ui| {
                    let l = ui.label(RichText::new("Application ID").color(TEXT));
                    let e = ui.add(egui::TextEdit::singleline(&mut self.discord_text).desired_width(210.0).char_limit(24)).labelled_by(l.id);
                    if e.changed() {
                        let id = self.discord_text.trim().to_string();
                        if valid_discord_id(&id) && id != self.config.discord_client_id {
                            self.config.discord_client_id = id;
                            self.save();
                        }
                    }
                    if ui.add_enabled(self.discord_text != DEFAULT_DISCORD_ID, egui::Button::new("Use the default")).clicked() {
                        self.discord_text = DEFAULT_DISCORD_ID.into();
                        self.config.discord_client_id = DEFAULT_DISCORD_ID.into();
                        self.save();
                    }
                });
                let ok = valid_discord_id(self.discord_text.trim());
                ui.label(RichText::new(if ok { "Used for Rich Presence the next time the game starts. You can switch Rich Presence off in the game's settings." } else { "An Application ID is a number of about 19 digits. The last valid one is still in use." }).size(13.0).color(if ok { DIM } else { RED }));

                ui.add_space(18.0);
                heading(ui, "Launcher");
                if ui.checkbox(&mut self.config.keep_open, "Keep the launcher open while playing").changed() {
                    self.save();
                }
            });
        });
    }
}

impl eframe::App for Launcher {
    fn ui(&mut self, ui: &mut egui::Ui, _: &mut eframe::Frame) {
        self.receive(ui.ctx());
        let plain = |c| egui::Frame::new().fill(c);
        egui::Panel::left("side").exact_size(170.0).resizable(false).show_separator_line(false).frame(plain(SIDE)).show(ui, |ui| self.sidebar(ui));
        egui::Panel::bottom("bar").exact_size(96.0).resizable(false).show_separator_line(false).frame(plain(BAR)).show(ui, |ui| self.bottom_bar(ui));
        egui::CentralPanel::default().frame(plain(BG)).show(ui, |ui| match self.tab {
            Tab::Play => self.play_page(ui),
            Tab::Settings => self.settings_page(ui),
        });
    }
    fn on_exit(&mut self, _: Option<&eframe::glow::Context>) {
        if let Some(b) = &self.busy {
            b.cancel.store(true, Ordering::Relaxed);
        }
    }
}

fn heading(ui: &mut egui::Ui, t: &str) {
    ui.label(RichText::new(t).size(18.0).strong().color(GOLD));
    ui.add_space(4.0);
}

/// Chunky and beveled, like a block.
fn big_button(ui: &mut egui::Ui, r: Rect, word: &str, sub: &str, enabled: bool) -> bool {
    let resp = ui.interact(r, ui.scope_id().with("play"), if enabled { Sense::click() } else { Sense::hover() });
    resp.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, enabled, format!("{word} {sub}")));
    let down = enabled && resp.is_pointer_button_down_on();
    let base = if !enabled { Color32::from_rgb(0x45, 0x4a, 0x44) } else if resp.hovered() { Color32::from_rgb(0x4a, 0xa3, 0x33) } else { GREEN };
    let shade = |c: Color32, k: f32| Color32::from_rgb((c.r() as f32 * k).min(255.0) as u8, (c.g() as f32 * k).min(255.0) as u8, (c.b() as f32 * k).min(255.0) as u8);
    let p = ui.painter();
    p.rect_filled(r.expand(3.0), 0, if resp.has_focus() { GOLD } else { EDGE });
    p.rect_filled(r, 0, base);
    p.rect_filled(Rect::from_min_size(r.min, vec2(r.width(), 4.0)), 0, shade(base, if down { 0.6 } else { 1.45 }));
    p.rect_filled(Rect::from_min_size(r.left_bottom() - vec2(0.0, 6.0), vec2(r.width(), 6.0)), 0, shade(base, if down { 1.0 } else { 0.6 }));
    let y = if down { 2.0 } else { 0.0 };
    let mid = r.center() + vec2(0.0, y);
    p.text(mid + vec2(1.0, -6.0), Align2::CENTER_CENTER, word, FontId::proportional(25.0), Color32::from_black_alpha(150));
    p.text(mid + vec2(0.0, -8.0), Align2::CENTER_CENTER, word, FontId::proportional(25.0), Color32::WHITE);
    p.text(mid + vec2(0.0, 15.0), Align2::CENTER_CENTER, sub, FontId::proportional(13.0), Color32::from_white_alpha(225));
    if enabled {
        resp.on_hover_cursor(egui::CursorIcon::PointingHand).clicked()
    } else {
        false
    }
}

/// The game's name in 5 x 7 blocks, with a dark edge and a lighter top.
fn pixel_title(p: &egui::Painter, mid: Pos2, px: f32, text: &str) {
    fn glyph(c: char) -> [u8; 7] {
        match c {
            'E' => [31, 16, 16, 30, 16, 16, 31],
            'X' => [17, 17, 10, 4, 10, 17, 17],
            'P' => [30, 17, 17, 30, 16, 16, 16],
            'R' => [30, 17, 17, 30, 20, 18, 17],
            'I' => [31, 4, 4, 4, 4, 4, 31],
            'M' => [17, 27, 21, 21, 17, 17, 17],
            'N' => [17, 25, 21, 19, 17, 17, 17],
            'T' => [31, 4, 4, 4, 4, 4, 4],
            'A' => [14, 17, 17, 31, 17, 17, 17],
            'L' => [16, 16, 16, 16, 16, 16, 31],
            _ => [0; 7],
        }
    }
    let (w, h) = ((text.len() as f32 * 6.0 - 1.0) * px, 7.0 * px);
    let at = pos2((mid.x - w / 2.0).round(), (mid.y - h / 2.0).round());
    for pass in 0..2 {
        for (i, c) in text.chars().enumerate() {
            for (y, row) in glyph(c).into_iter().enumerate() {
                for x in (0..5).filter(|x| row >> (4 - x) & 1 == 1) {
                    let r = Rect::from_min_size(at + vec2((i as f32 * 6.0 + x as f32) * px, y as f32 * px), Vec2::splat(px));
                    if pass == 0 {
                        p.rect_filled(Rect::from_min_max(r.min - Vec2::splat(px * 0.5), r.max + vec2(px * 0.5, px)), 0, EDGE);
                    } else {
                        p.rect_filled(r, 0, if y < 3 { Color32::from_rgb(0xff, 0xe8, 0x8a) } else { GOLD });
                    }
                }
            }
        }
    }
}

fn picture(ctx: &egui::Context, name: &str, png: &[u8]) -> egui::TextureHandle {
    let i = eframe::icon_data::from_png_bytes(png).expect("built-in picture");
    ctx.load_texture(name, egui::ColorImage::from_rgba_unmultiplied([i.width as usize, i.height as usize], &i.rgba), egui::TextureOptions::NEAREST)
}

fn style(ctx: &egui::Context) {
    ctx.set_theme(egui::Theme::Dark);
    ctx.all_styles_mut(|s| {
        s.spacing.button_padding = vec2(12.0, 6.0);
        s.spacing.item_spacing = vec2(8.0, 6.0);
        let v = &mut s.visuals;
        v.panel_fill = BG;
        v.window_fill = CARD;
        v.extreme_bg_color = SIDE;
        v.selection.bg_fill = GREEN;
        v.selection.stroke = Stroke::new(1.0, Color32::WHITE);
        v.window_corner_radius = CornerRadius::ZERO;
        v.menu_corner_radius = CornerRadius::ZERO;
        for (w, fill, edge) in [(&mut v.widgets.inactive, Color32::from_rgb(0x3a, 0x3a, 0x44), EDGE), (&mut v.widgets.hovered, Color32::from_rgb(0x4a, 0x4a, 0x57), GOLD), (&mut v.widgets.active, Color32::from_rgb(0x30, 0x30, 0x38), GOLD), (&mut v.widgets.open, Color32::from_rgb(0x30, 0x30, 0x38), GOLD)] {
            w.corner_radius = CornerRadius::ZERO;
            w.bg_fill = fill;
            w.weak_bg_fill = fill;
            w.bg_stroke = Stroke::new(1.0, edge);
            w.fg_stroke = Stroke::new(1.0, TEXT);
            w.expansion = 0.0;
        }
    });
}

/// Shown when the launcher can't even open its folder.
struct Broken(String);
impl eframe::App for Broken {
    fn ui(&mut self, ui: &mut egui::Ui, _: &mut eframe::Frame) {
        let r = ui.max_rect();
        ui.painter().rect_filled(r, 0, BG);
        ui.painter().rect_stroke(r.shrink(10.0), 0, Stroke::new(1.0, EDGE), StrokeKind::Inside);
        ui.painter().text(r.center(), Align2::CENTER_CENTER, &self.0, FontId::proportional(15.0), RED);
    }
}

fn main() -> eframe::Result {
    let icon = eframe::icon_data::from_png_bytes(include_bytes!("../assets/icon.png")).expect("built-in picture");
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default().with_inner_size([980.0, 620.0]).with_min_inner_size([820.0, 520.0]).with_icon(icon).with_app_id("dev.thevoiceswontstop.launcher"),
        centered: true,
        ..Default::default()
    };
    eframe::run_native("Experimental Launcher", options, Box::new(|cc| {
        Ok(match Store::open() {
            Ok(s) => Box::new(Launcher::new(cc, s)) as Box<dyn eframe::App>,
            Err(e) => Box::new(Broken(e)),
        })
    }))
}
