// Windows host for the FluidicStudio React UI.
// The Python adapter is a separate process on loopback (127.0.0.1:8765). The host does not
// proxy hardware commands: the WebView talks to the adapter directly, as allowed by the CSP.
// The one exception is closing the window, which asks the adapter to stop every output.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

/// Stop outputs, camera and logging, as the previous app did when its window closed.
fn release_hardware() {
    let address = SocketAddr::from(([127, 0, 0, 1], 8765));
    let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_secs(1)) else {
        return; // no adapter, so nothing is connected
    };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let request = "POST /api/release HTTP/1.1\r\nHost: 127.0.0.1:8765\r\nOrigin: http://tauri.localhost\r\n\
                   Content-Type: application/json\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}";
    if stream.write_all(request.as_bytes()).is_ok() {
        let _ = stream.read_to_end(&mut Vec::new()); // wait until the outputs are off
    }
}

fn main() {
    tauri::Builder::default()
        .on_window_event(|_window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                release_hardware();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running FluidicStudio");
}
