use std::f64::consts::{PI, TAU};

use rocket_contracts::{
    ErrorCode, ExtensionValue, FrameTransform, ScienceState, VERSION, Verification,
};
use rocket_math::units::{Quantity, Unit};
use rocket_math::{Quaternion, Tolerance, Vector3};
use rocket_numerics::{
    EventSettings, FailureKind, Limits, Method, Report, Sample, Settings, Termination,
    solve_with_control,
};
use rocket_physics::{
    COMPONENTS, Cartesian, Fixture, Input, Measured, Model, ModelId, education_clock,
    education_frame,
};

fn settings(step: f64) -> Settings<COMPONENTS> {
    Settings {
        method: Method::FixedRk4 { step },
        limits: Limits::default(),
        state_bounds: None,
        event: EventSettings::default(),
    }
}

fn run<'a>(
    model: &Model,
    time: &'a rocket_contracts::SimulationTime,
    end: f64,
    settings: Settings<COMPONENTS>,
) -> Report<'a, COMPONENTS> {
    let problem = model
        .problem(time, end, settings, Some(model.metadata().reference))
        .unwrap();
    let mut guard = model;
    solve_with_control(&problem, |_, y| model.derivative(y), &[], &mut guard)
}

fn completed(model: &Model, end: f64, step: f64) -> Sample<COMPONENTS> {
    let clock = education_clock();
    let report = run(model, &clock, end, settings(step));
    assert_eq!(report.termination, Termination::EndReached);
    report.last.unwrap()
}

fn near(actual: f64, expected: f64, abs: f64) {
    assert!(
        (actual - expected).abs() <= abs,
        "actual={actual:e}, expected={expected:e}, abs_limit={abs:e}"
    );
}

fn number(state: &ScienceState, name: &str) -> f64 {
    let entry = state.extensions.as_ref().unwrap()[0]
        .entries
        .iter()
        .find(|entry| entry.key == name)
        .unwrap();
    match entry.value {
        ExtensionValue::Number(number) => number,
        _ => panic!("expected numeric diagnostic"),
    }
}

fn cart(position_m: [f64; 3], velocity_m_per_s: [f64; 3]) -> Cartesian {
    Cartesian {
        position_m,
        velocity_m_per_s,
    }
}

fn unit(n: f64, symbol: &str) -> Quantity {
    Quantity::from_unit(n, Unit::lookup(symbol).unwrap()).unwrap()
}

fn moments(values: [f64; 3]) -> [Quantity; 3] {
    values.map(|value| unit(1.0, "kg").product(unit(value, "m^2")).unwrap())
}

fn meters_between(state: &[f64; COMPONENTS]) -> [f64; 3] {
    std::array::from_fn(|axis| state[6 + axis] - state[axis])
}

#[test]
fn newton_work_and_inertia_match_closed_forms() {
    let clock = education_clock();
    let model = Fixture::ConstantForce.model().unwrap();
    let sample = completed(&model, 2.0, 0.125);
    assert_eq!(sample.state[..6], [9.0, 1.0, 2.5, 7.0, -1.5, -0.25]);
    let science = model
        .snapshot("force", &clock, &sample, 16)
        .unwrap()
        .primary;
    near(number(&science, "netWorkJ"), 50.0, 2e-13);
    near(number(&science, "workEnergyResidualJ"), 0.0, 2e-13);
    assert_eq!(number(&science, "momentumX"), 14.0);
    assert_eq!(number(&science, "massKg"), 2.0);
    assert_eq!(science.verification, Verification::Limited);

    let p = Model::particle(
        &education_frame(),
        cart([1.0; 3], [0.25, -0.5, 0.75]),
        Measured::new(2_000.0, "g"),
        [Measured::new(0.0, "N"); 3],
        None,
    )
    .unwrap();
    let inertial = completed(&p, 4.0, 0.125);
    assert_eq!(inertial.state[..7], [2.0, -1.0, 4.0, 0.25, -0.5, 0.75, 0.0]);
}

#[test]
fn linear_damping_removes_mechanical_energy_and_rk4_converges() {
    let model = Fixture::LinearDamping.model().unwrap();
    let reference = 2.0 * (-1.0_f64).exp();
    let mut errors = [0.0_f64; 3];
    for (i, h) in [0.125, 0.0625, 0.03125].into_iter().enumerate() {
        let sample = completed(&model, 1.0, h);
        errors[i] = (sample.state[3] - reference).abs();
        near(sample.state[0], 2.0 - reference, 2e-6);
        assert!(sample.state[6] < 0.0);
    }
    assert!(
        errors
            .windows(2)
            .all(|pair| (14.0..18.0).contains(&(pair[0] / pair[1]))),
        "{errors:?}"
    );
    let sample = completed(&model, 1.0, 1.0 / 128.0);
    let state = model
        .snapshot("damping", &education_clock(), &sample, 128)
        .unwrap()
        .primary;
    near(sample.state[3], reference, 1e-10);
    near(number(&state, "kineticJ"), 4.0 * (-2.0_f64).exp(), 3e-10);
    near(
        number(&state, "netWorkJ"),
        4.0 * ((-2.0_f64).exp() - 1.0),
        3e-9,
    );
}

#[test]
fn principal_rotation_and_spherical_rotation_match_independent_quaternions() {
    let frame = education_frame();
    let model = Fixture::FreeRotor.model().unwrap();
    let spin = completed(&model, PI, 0.01);
    let science = model
        .snapshot("disc", &education_clock(), &spin, 315)
        .unwrap()
        .primary;
    let rotation = science.rotation.as_ref().unwrap();
    near(rotation.orientation[0], 0.0, 2e-11);
    near(rotation.orientation[3], 1.0, 2e-11);
    near(number(&science, "rotationalKineticJ"), 2.0, 1e-12);
    near(number(&science, "angularMomentumZ"), 4.0, 1e-12);

    let sphere = Model::free_rotor(
        &frame,
        moments([3.0; 3]),
        [1.0, 0.0, 0.0, 0.0],
        [1.0, 2.0, 2.0],
    )
    .unwrap();
    let sample = completed(&sphere, 0.5, 0.002);
    let science = sphere
        .snapshot("sphere", &education_clock(), &sample, 250)
        .unwrap()
        .primary;
    let actual = science.rotation.unwrap().orientation;
    let expected = [
        0.75_f64.cos(),
        0.75_f64.sin() / 3.0,
        0.75_f64.sin() * 2.0 / 3.0,
        0.75_f64.sin() * 2.0 / 3.0,
    ];
    for (a, b) in actual.into_iter().zip(expected) {
        near(a, b, 2e-12);
    }
}

#[test]
fn triaxial_free_rotation_keeps_spatial_angular_momentum_and_exports_a_unit_rotation() {
    let tolerance = Tolerance::new(1e-9, 1e-9).unwrap();
    let q = Quaternion::from_axis_angle(Vector3::new([0.0, 1.0, 0.0]).unwrap(), 0.7).unwrap();
    let model = Model::free_rotor(
        &education_frame(),
        moments([2.0, 3.0, 4.0]),
        q.components(),
        [0.4, 0.6, 0.8],
    )
    .unwrap();
    let clock = education_clock();
    let initial = model
        .snapshot(
            "triaxial",
            &clock,
            &Sample {
                seconds: 0.0,
                state: model.initial(),
            },
            0,
        )
        .unwrap()
        .primary;
    let sample = completed(&model, 32.0, 0.01);
    assert!((sample.state[4] - 0.4).abs() > 0.05);
    let science = model
        .snapshot("triaxial", &clock, &sample, 3_200)
        .unwrap()
        .primary;
    for key in [
        "rotationalKineticJ",
        "angularMomentumX",
        "angularMomentumY",
        "angularMomentumZ",
    ] {
        near(number(&science, key), number(&initial, key), 2e-9);
    }
    let q =
        Quaternion::from_unit_components(science.rotation.unwrap().orientation, tolerance).unwrap();
    let direction = Vector3::new([0.1, -1.0, 0.3]).unwrap();
    assert!(
        q.inverse()
            .rotate(q.rotate(direction).unwrap())
            .unwrap()
            .approx_eq(direction, tolerance)
    );
}

#[test]
fn two_body_force_has_equal_opposite_momenta_and_a_separation_floor() {
    let model = Fixture::GravityPair.model().unwrap();
    let clock = education_clock();
    let derivative = model.derivative(&model.initial()).unwrap();
    near(derivative[3], 0.5, 2e-15);
    near(derivative[9], -0.5, 2e-15);
    let initial = model
        .snapshot(
            "gravity",
            &clock,
            &Sample {
                seconds: 0.0,
                state: model.initial(),
            },
            0,
        )
        .unwrap()
        .primary;
    let report = run(&model, &clock, 2.0, settings(0.01));
    assert!(matches!(report.termination, Termination::Failed(ref e)
        if e.kind == FailureKind::Singularity && e.fault.field.as_deref() == Some("separation")));
    let sample = report.last.unwrap();
    let last = model
        .snapshot("gravity", &clock, &sample, report.work.accepted)
        .unwrap()
        .primary;
    assert!(sample.seconds > 0.8 && sample.seconds < 2.0);
    assert!(number(&last, "separationM") > 0.25);
    near(number(&last, "momentumX"), 0.0, 2e-6);
    near(
        number(&last, "energyJ") / number(&initial, "energyJ"),
        1.0,
        1e-5,
    );

    // Endpoints outside the exclusion sphere can still bracket a crossing.
    let previous = Sample {
        seconds: 0.0,
        state: model.initial(),
    };
    let mut flipped = previous.state;
    flipped[0] = 0.5;
    flipped[6] = -0.5;
    assert!(
        model
            .validate_sample(
                Some(&previous),
                &Sample {
                    seconds: 0.125,
                    state: flipped
                }
            )
            .is_err()
    );
}

#[test]
fn circular_orbit_converges_and_preserves_invariants_over_ten_periods() {
    let model = Fixture::CircularOrbit.model().unwrap();
    let clock = education_clock();
    let reference = [0.0, 1.0, 0.0];
    let errors = [0.1, 0.05, 0.025].map(|step| {
        let position = meters_between(&completed(&model, TAU / 4.0, step).state);
        position
            .into_iter()
            .zip(reference)
            .map(|(a, b)| (a - b).abs())
            .fold(0.0, f64::max)
    });
    println!("dev05-convergence quarter-orbit max absolute position errors={errors:?}");
    assert!(
        errors
            .windows(2)
            .all(|pair| (13.0..20.0).contains(&(pair[0] / pair[1]))),
        "{errors:?}"
    );
    let start = model
        .snapshot(
            "orbit",
            &clock,
            &Sample {
                seconds: 0.0,
                state: model.initial(),
            },
            0,
        )
        .unwrap()
        .primary;
    let report = run(&model, &clock, 10.0 * TAU, settings(0.02));
    assert_eq!(report.termination, Termination::EndReached);
    let sample = report.last.unwrap();
    let end = model
        .snapshot("orbit", &clock, &sample, report.work.accepted)
        .unwrap()
        .primary;
    println!(
        "dev05-invariants position_y={:e} energy_rel={:e} angular_momentum_rel={:e} total_y_momentum={:e}",
        meters_between(&sample.state)[1],
        (number(&end, "energyJ") / number(&start, "energyJ") - 1.0).abs(),
        (number(&end, "angularMomentumZ") / number(&start, "angularMomentumZ") - 1.0).abs(),
        number(&end, "momentumY"),
    );
    near(meters_between(&sample.state)[1], 0.0, 2e-6);
    near(
        number(&end, "energyJ") / number(&start, "energyJ"),
        1.0,
        1e-7,
    );
    near(
        number(&end, "angularMomentumZ") / number(&start, "angularMomentumZ"),
        1.0,
        1e-7,
    );
    near(number(&end, "momentumY"), 0.0, 2e-4);
    near(number(&end, "periodS"), TAU, 2e-6);
    assert_eq!(number(&end, "totalMassKg"), number(&start, "totalMassKg"));
}

#[test]
fn ellipse_matches_keplers_equation_period_and_areal_rate() {
    let model = Fixture::EllipticOrbit.model().unwrap();
    let clock = education_clock();
    let eccentricity = 0.4_f64;
    let b = (1.0 - eccentricity * eccentricity).sqrt();
    let config = Settings {
        method: Method::AdaptiveRk4 {
            initial_step: 0.02,
            min_step: 1e-8,
            max_step: 0.05,
            absolute: [1e-12; COMPONENTS],
            relative: 1e-12,
        },
        ..settings(0.02)
    };
    for (t, expected) in [
        (PI / 2.0 - eccentricity, [-eccentricity, b, 0.0]),
        (PI, [-1.4, 0.0, 0.0]),
        (TAU, [0.6, 0.0, 0.0]),
    ] {
        let report = run(&model, &clock, t, config);
        assert_eq!(report.termination, Termination::EndReached);
        let sample = report.last.unwrap();
        let state = model
            .snapshot("ellipse", &clock, &sample, report.work.accepted)
            .unwrap();
        for (a, b) in meters_between(&sample.state).into_iter().zip(expected) {
            near(a, b, 2e-8);
        }
        near(number(&state.primary, "eccentricity"), eccentricity, 1e-9);
        near(number(&state.primary, "periodS"), TAU, 2e-8);
        near(number(&state.primary, "arealRateM2PerS"), 0.5 * b, 2e-9);
        assert_eq!(state.companion.unwrap().time, state.primary.time);
    }
}

#[test]
fn domain_and_contract_reject_invalid_mass_units_frames_rotations_and_time() {
    let frame = education_frame();
    let body = cart([0.0; 3], [0.0; 3]);
    let force = [Measured::new(0.0, "N"); 3];
    for invalid in [f64::NAN, f64::INFINITY, 0.0, -1.0, f64::MAX] {
        assert!(Model::particle(&frame, body, Measured::new(invalid, "kg"), force, None).is_err());
    }
    assert_eq!(
        Model::particle(&frame, body, Measured::new(2.0, "m"), force, None)
            .unwrap_err()
            .code,
        ErrorCode::InvalidUnit
    );
    assert_eq!(
        Model::free_rotor(&frame, [unit(1.0, "kg"); 3], [1.0, 0.0, 0.0, 0.0], [0.0; 3])
            .unwrap_err()
            .code,
        ErrorCode::InvalidUnit
    );
    assert_eq!(
        Model::free_rotor(&frame, moments([2.0; 3]), [0.0; 4], [0.0; 3])
            .unwrap_err()
            .code,
        ErrorCode::InvalidRotation
    );
    assert!(
        Model::free_rotor(
            &frame,
            moments([1.0, 2.0, 4.0]),
            [1.0, 0.0, 0.0, 0.0],
            [0.0; 3]
        )
        .is_err()
    );
    assert!(
        Model::mutual_gravity(
            &frame,
            [body; 2],
            [Measured::new(1e9, "kg"); 2],
            Measured::new(0.2, "m")
        )
        .is_err()
    );
    assert!(
        Model::bound_orbit(
            &frame,
            [body, cart([1.0, 0.0, 0.0], [0.0; 3])],
            [Measured::new(1e9, "kg"); 2],
            Measured::new(0.2, "m")
        )
        .is_err()
    );
    assert!(
        Model::particle(
            &frame,
            cart([1e308, 0.0, 0.0], [0.0; 3]),
            Measured::new(2.0, "kg"),
            force,
            None
        )
        .is_err()
    );

    let damped = Model::particle(
        &frame,
        body,
        Measured::new(2.0, "kg"),
        force,
        Some(Measured::new(0.05, "s")),
    )
    .unwrap();
    assert_eq!(
        damped
            .problem(&education_clock(), 1.0, settings(0.25), None)
            .unwrap_err()
            .code,
        ErrorCode::InvalidRange
    );

    let mut bad_frame = frame;
    bad_frame.handedness = "left".into();
    assert_eq!(
        Model::particle(&bad_frame, body, Measured::new(2.0, "kg"), force, None)
            .unwrap_err()
            .code,
        ErrorCode::InvalidFrame
    );
    let model = Fixture::CircularOrbit.model().unwrap();
    assert!(
        model
            .problem(&education_clock(), 65.0, settings(0.02), None)
            .is_err()
    );
    assert!(
        model
            .problem(&education_clock(), TAU, settings(0.25), None)
            .is_err()
    );
    for (id, inputs) in [
        (
            ModelId::Particle,
            &[Input::Mass, Input::Force, Input::DampingTime][..],
        ),
        (ModelId::Gravity, &[Input::Mass, Input::Separation][..]),
        (ModelId::Orbit, &[Input::Mass, Input::Separation][..]),
    ] {
        for &input in inputs {
            id.input(input).unwrap().validate().unwrap();
        }
    }
}

#[test]
fn physics_state_roundtrips_common_frame_time_and_units() {
    let model = Fixture::ConstantForce.model().unwrap();
    let clock = education_clock();
    let sample = completed(&model, 2.0, 0.125);
    let science = model
        .snapshot("contract", &clock, &sample, 16)
        .unwrap()
        .primary;
    assert_eq!(
        ScienceState::from_json(&science.to_json().unwrap()).unwrap(),
        science
    );
    let transform = FrameTransform {
        version: VERSION,
        source_frame_id: science.frame_id.clone(),
        target_frame_id: "other-axes".into(),
        epoch_id: clock.epoch_id.clone(),
        scale: clock.scale,
        valid_seconds: clock.valid_seconds,
        translation_m: [7.0, 1.0, -2.0],
        orientation: [2.0_f64.sqrt() / 2.0, 0.0, 0.0, 2.0_f64.sqrt() / 2.0],
    };
    let map = transform
        .at(&science.frame_id, "other-axes", &science.time)
        .unwrap();
    let v = Vector3::new(science.velocity).unwrap();
    let p = Vector3::new(science.position).unwrap();
    let tolerance = Tolerance::new(1e-13, 1e-13).unwrap();
    assert!(
        map.inverse()
            .unwrap()
            .point(map.point(p).unwrap())
            .unwrap()
            .approx_eq(p, tolerance)
    );
    assert!(
        map.inverse()
            .unwrap()
            .direction(map.direction(v).unwrap())
            .unwrap()
            .approx_eq(v, tolerance)
    );
}

#[test]
fn termination_and_work_limits_keep_the_last_accepted_sample() {
    let model = Fixture::EllipticOrbit.model().unwrap();
    let mut config = settings(0.02);
    let clock = education_clock();
    config.limits.attempts = 2;
    let report = run(&model, &clock, TAU, config);
    assert!(
        matches!(report.termination, Termination::Failed(ref e) if e.kind == FailureKind::AttemptLimit)
    );
    assert_eq!(report.work.derivative_evaluations, 8);
    assert_eq!(report.last.unwrap().seconds, 0.04);
    config.method = Method::AdaptiveRk4 {
        initial_step: 0.05,
        min_step: 0.05,
        max_step: 0.05,
        absolute: [1e-16; COMPONENTS],
        relative: 0.0,
    };
    let report = run(&model, &clock, TAU, config);
    assert!(
        matches!(report.termination, Termination::Failed(ref e) if e.kind == FailureKind::ToleranceNotMet)
    );
    assert_eq!(report.last.unwrap().seconds, 0.0);
}

#[test]
#[ignore = "opt-in release measurement, not a timing assertion"]
fn measure_educational_workload() {
    let model = Fixture::CircularOrbit.model().unwrap();
    let clock = education_clock();
    let config = settings(0.01);
    let _ = run(&model, &clock, TAU, config);
    for _ in 0..5 {
        let start = std::time::Instant::now();
        let report = std::hint::black_box(run(&model, &clock, TAU, config));
        let duration = start.elapsed();
        assert_eq!(report.termination, Termination::EndReached);
        let displ = meters_between(&report.last.unwrap().state);
        println!(
            "dev05-native us={} rhs={} accepted={} relative={:?}",
            duration.as_micros(),
            report.work.derivative_evaluations,
            report.work.accepted,
            displ
        );
    }
}
