use rocket_contracts::ScienceState;
use rocket_math::{Quaternion, RigidTransform, Vector3};
use std::{hint::black_box, time::Instant};

fn measure<T>(label: &str, count: u32, mut operation: impl FnMut() -> T) {
    for _ in 0..1_000 {
        black_box(operation());
    }
    let start = Instant::now();
    for _ in 0..count {
        black_box(operation());
    }
    let elapsed = start.elapsed();
    println!(
        "{label}: {count} operations, {:.3} ms total, {:.3} ns/op",
        elapsed.as_secs_f64() * 1e3,
        elapsed.as_secs_f64() * 1e9 / f64::from(count)
    );
}

fn main() {
    let fixture: serde_json::Value =
        serde_json::from_str(include_str!("../../../tests/fixtures/science-v1.json")).unwrap();
    let json = fixture["samples"]["rich"]["value"].to_string();
    let state = ScienceState::from_json(&json).unwrap();
    let axis = Vector3::new([0.0, 0.0, 1.0]).unwrap();
    let transform = RigidTransform {
        rotation: Quaternion::from_axis_angle(axis, std::f64::consts::FRAC_PI_2).unwrap(),
        translation: Vector3::new([10.0, -2.0, 0.0]).unwrap(),
    };
    let point = Vector3::new([3.0, 4.0, 5.0]).unwrap();
    println!("rich state: {} bytes", json.len());
    measure("rigid point", 250_000, || {
        black_box(transform).point(black_box(point)).unwrap()
    });
    measure("state validation", 40_000, || {
        black_box(&state).validate().unwrap()
    });
    measure("JSON decode + validation", 20_000, || {
        ScienceState::from_json(black_box(&json)).unwrap()
    });
}
