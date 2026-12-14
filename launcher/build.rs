// Puts the icon and version details into the .exe.
fn main() {
    println!("cargo:rerun-if-changed=assets/icon.ico");
    #[cfg(windows)]
    {
        let mut r = winresource::WindowsResource::new();
        r.set_icon("assets/icon.ico").set("ProductName", "Experimental Launcher").set("FileDescription", "Experimental Launcher");
        r.compile().expect("the Windows SDK is needed for the icon");
    }
}
