//! MSFS 2020 / 2024 telemetry via SimConnect.
//! Emits two events to the UI:
//!   "sim-status"    -> { status: "OFFLINE" | "LIVE", simName?: string }
//!   "sim-telemetry" -> { lat, lon, alt, gs, hdg, vs, onGround, parkingBrake }

use std::sync::{atomic::AtomicBool, Arc};
use tauri::AppHandle;

#[cfg(windows)]
pub fn spawn(app: AppHandle, stop: Arc<AtomicBool>) {
    std::thread::spawn(move || windows_impl::run(app, stop));
}

#[cfg(not(windows))]
pub fn spawn(app: AppHandle, _stop: Arc<AtomicBool>) {
    // SimConnect only exists on Windows. On other systems just report "offline".
    use tauri::Emitter;
    let _ = app.emit("sim-status", serde_json::json!({ "status": "OFFLINE" }));
}

#[cfg(windows)]
mod windows_impl {
    use super::*;
    use serde::Serialize;
    use simconnect_sdk::{Notification, SimConnect, SimConnectObject};
    use std::{sync::atomic::Ordering, thread::sleep, time::Duration};
    use tauri::Emitter;

    /// Data requested from the simulator (roughly 5 updates per second).
    #[derive(Debug, Clone, SimConnectObject)]
    #[simconnect(period = "visual-frame", interval = 10)]
    #[allow(dead_code)]
    struct Plane {
        #[simconnect(name = "PLANE LATITUDE", unit = "degrees")]
        lat: f64,
        #[simconnect(name = "PLANE LONGITUDE", unit = "degrees")]
        lon: f64,
        #[simconnect(name = "PLANE ALTITUDE", unit = "feet")]
        alt: f64,
        #[simconnect(name = "GROUND VELOCITY", unit = "knots")]
        gs: f64,
        #[simconnect(name = "PLANE HEADING DEGREES MAGNETIC", unit = "degrees")]
        hdg: f64,
        #[simconnect(name = "VERTICAL SPEED", unit = "feet per minute")]
        vs: f64,
        #[simconnect(name = "SIM ON GROUND")]
        on_ground: bool,
        #[simconnect(name = "BRAKE PARKING INDICATOR")]
        parking_brake: bool,
    }

    #[derive(Serialize, Clone)]
    #[serde(rename_all = "camelCase")]
    struct Telemetry {
        lat: f64,
        lon: f64,
        alt: f64,
        gs: f64,
        hdg: f64,
        vs: f64,
        on_ground: bool,
        parking_brake: bool,
    }

    fn emit_status(app: &AppHandle, last: &mut &'static str, status: &'static str) {
        if *last == status {
            return;
        }
        *last = status;
        let payload = if status == "LIVE" {
            serde_json::json!({ "status": "LIVE", "simName": "Microsoft Flight Simulator" })
        } else {
            serde_json::json!({ "status": status })
        };
        let _ = app.emit("sim-status", payload);
    }

    /// Sleeps up to `secs`, waking early if the app asked us to stop.
    fn wait(stop: &AtomicBool, secs: u64) {
        for _ in 0..(secs * 10) {
            if stop.load(Ordering::SeqCst) {
                return;
            }
            sleep(Duration::from_millis(100));
        }
    }

    pub fn run(app: AppHandle, stop: Arc<AtomicBool>) {
        let mut last: &'static str = "";

        while !stop.load(Ordering::SeqCst) {
            match SimConnect::new("FS Freight Ops") {
                Ok(mut client) => {
                    'session: loop {
                        if stop.load(Ordering::SeqCst) {
                            return;
                        }
                        match client.get_next_dispatch() {
                            Ok(Some(Notification::Open)) => {
                                if client.register_object::<Plane>().is_ok() {
                                    emit_status(&app, &mut last, "LIVE");
                                }
                            }
                            Ok(Some(Notification::Object(obj))) => {
                                if let Ok(p) = Plane::try_from(&obj) {
                                    let _ = app.emit(
                                        "sim-telemetry",
                                        Telemetry {
                                            lat: p.lat,
                                            lon: p.lon,
                                            alt: p.alt,
                                            gs: p.gs,
                                            hdg: p.hdg,
                                            vs: p.vs,
                                            on_ground: p.on_ground,
                                            parking_brake: p.parking_brake,
                                        },
                                    );
                                }
                            }
                            Ok(Some(Notification::Quit)) => break 'session,
                            Ok(_) => {}
                            Err(_) => break 'session,
                        }
                        sleep(Duration::from_millis(16));
                    }
                    emit_status(&app, &mut last, "OFFLINE");
                }
                Err(_) => emit_status(&app, &mut last, "OFFLINE"),
            }
            // Sim not running (or just closed): try again in a few seconds.
            wait(&stop, 3);
        }
    }
}
