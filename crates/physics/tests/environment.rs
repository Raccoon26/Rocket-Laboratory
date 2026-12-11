use std::f64::consts::{FRAC_PI_2, TAU};
use std::hint::black_box;
use std::time::Instant;

use rocket_contracts::{
    ErrorCode, Interval, SimulationTime, TimeScale, VERSION, Verification, WireUint,
};
use rocket_math::units::{Quantity, Unit};
use rocket_physics::environment::{
    Altitude, AltitudeKind, AtmosphereRow, EARTH_SPIN_EPOCH, EarthShape, GEOMETRIC_MAX_M,
    GEOPOTENTIAL_MAX_M, Geodetic, MAX_PROFILE_ROWS, VirtualAtmosphere, VirtualProfile, Weather,
    atmosphere, cartesian_to_geodetic, earth_spin, geodetic_to_cartesian, layers,
};

fn altitude(basis: AltitudeKind, value: f64, unit: &str) -> Altitude {
    Altitude {
        basis,
        value,
        unit: unit.into(),
    }
}

fn close(actual: f64, expected: f64, tolerance: f64) {
    assert!(
        (actual - expected).abs() <= tolerance,
        "{actual:.16e} vs {expected:.16e} (limit {tolerance:.3e})"
    );
}

#[test]
fn atmosphere_matches_published_geometric_altitude_rows() {
    for line in include_str!("../../../tests/fixtures/ussa1976-geometric.csv")
        .lines()
        .skip(1)
    {
        let values: Vec<f64> = line
            .split(',')
            .map(|field| field.parse().unwrap())
            .collect();
        let [z, temperature, pressure, density] = values.try_into().unwrap();
        let actual = atmosphere(&altitude(AltitudeKind::Geometric, z, "m")).unwrap();
        close(actual.temperature_k, temperature, 0.001);
        // Printed pressure mantissas have up to one last-place difference from modern recalculation.
        close(actual.pressure_pa, pressure, 1e-4 * pressure);
        close(actual.density_kg_per_m3, density, 5e-5 * density);
        assert_eq!(actual.model.verification, Verification::Limited);
    }
}

#[test]
fn atmosphere_is_continuous_through_all_six_geopotential_joins() {
    let profile = layers();
    assert_eq!(profile.supported_geometric_m.max, 80_000.0);
    for (i, boundary) in [11., 20., 32., 47., 51., 71.].into_iter().enumerate() {
        let below =
            atmosphere(&altitude(AltitudeKind::Geopotential, boundary - 1e-7, "km")).unwrap();
        let at = atmosphere(&altitude(AltitudeKind::Geopotential, boundary, "km")).unwrap();
        let above =
            atmosphere(&altitude(AltitudeKind::Geopotential, boundary + 1e-7, "km")).unwrap();
        assert_eq!(
            [below.segment.index, at.segment.index, above.segment.index],
            [i, i + 1, i + 1]
        );
        assert!(below.pressure_pa > at.pressure_pa && at.pressure_pa > above.pressure_pa);
        close(below.temperature_k, above.temperature_k, 2e-6);
        close(below.pressure_pa, above.pressure_pa, at.pressure_pa * 5e-8);
        close(
            below.density_kg_per_m3,
            above.density_kg_per_m3,
            at.density_kg_per_m3 * 5e-8,
        );
    }
}

#[test]
fn atmosphere_converts_altitude_basis_and_rejects_outside_or_wrong_units() {
    let geometric = atmosphere(&altitude(AltitudeKind::Geometric, GEOMETRIC_MAX_M, "m")).unwrap();
    let potential = atmosphere(&altitude(
        AltitudeKind::Geopotential,
        GEOPOTENTIAL_MAX_M,
        "m",
    ))
    .unwrap();
    assert!(potential.geopotential_m < geometric.geometric_m);
    close(potential.geometric_m, geometric.geometric_m, 3e-11);
    assert_eq!(geometric.pressure_pa, potential.pressure_pa);
    for (value, unit, code) in [
        (-1., "m", ErrorCode::OutOfRange),
        (80_001., "m", ErrorCode::OutOfRange),
        (8., "s", ErrorCode::InvalidUnit),
        (f64::NAN, "m", ErrorCode::InvalidPayload),
        (f64::INFINITY, "m", ErrorCode::InvalidPayload),
    ] {
        assert_eq!(
            atmosphere(&altitude(AltitudeKind::Geometric, value, unit))
                .unwrap_err()
                .code,
            code
        );
    }
    let kelvin = Unit::lookup("K").unwrap();
    let difference = Unit::lookup("K_delta").unwrap();
    let celsius = Unit::lookup("degC").unwrap();
    let sea_level = atmosphere(&altitude(AltitudeKind::Geometric, 0., "m")).unwrap();
    let temperature = Quantity::from_unit(sea_level.temperature_k, kelvin).unwrap();
    assert_eq!(temperature.in_unit(celsius), Ok(15.));
    assert!(temperature.in_unit(difference).is_err());
}

#[test]
fn wgs84_matches_epsg_reference_and_axis_definition() {
    let reference = Geodetic {
        latitude_deg: 53. + 48. / 60. + 33.82 / 3600.,
        longitude_deg: 2. + 7. / 60. + 46.38 / 3600.,
        height_m: 73.,
    };
    let cartesian = geodetic_to_cartesian(EarthShape::Wgs84, reference).unwrap();
    for (actual, expected) in
        cartesian
            .position_m
            .into_iter()
            .zip([3_771_793.97, 140_253.34, 5_124_304.35])
    {
        close(actual, expected, 0.0051); // EPSG example is rounded to centimetres.
    }
    let anchor = Geodetic {
        latitude_deg: 0.,
        longitude_deg: 0.,
        height_m: 0.,
    };
    let equator = geodetic_to_cartesian(EarthShape::Wgs84, anchor).unwrap();
    assert_eq!(equator.position_m, [6_378_137., 0., 0.]);
    let east = geodetic_to_cartesian(
        EarthShape::Wgs84,
        Geodetic {
            longitude_deg: 90.,
            ..anchor
        },
    )
    .unwrap();
    close(east.position_m[0], 0., 1e-9);
    assert_eq!(east.position_m[1], equator.position_m[0]);
    let sphere = geodetic_to_cartesian(EarthShape::Sphere, anchor).unwrap();
    close(sphere.position_m[0], 6_371_008.771_415, 1e-6);
    assert_eq!(sphere.flattening, 0.);
    assert_eq!(equator.frame.handedness, "right");
}

#[test]
fn coordinate_round_trips_cover_poles_height_limits_and_the_antimeridian() {
    for surface in [EarthShape::Wgs84, EarthShape::Sphere] {
        for (lat, lon, h, canonical_lon) in [
            (87., 60., -10_000., 60.),
            (-47.1, -160., 100_000., -160.),
            (-90., -178., 0., 0.),
            (90., 179., 100_000., 0.),
            (2., 180., -10_000., -180.),
            (0., -180., 8., -180.),
        ] {
            let input = Geodetic {
                latitude_deg: lat,
                longitude_deg: lon,
                height_m: h,
            };
            let forward = geodetic_to_cartesian(surface, input).unwrap();
            let reverse = cartesian_to_geodetic(surface, forward.position_m)
                .unwrap()
                .coordinate;
            close(reverse.latitude_deg, lat, 3e-10);
            close(reverse.longitude_deg, canonical_lon, 3e-10);
            close(reverse.height_m, h, 2e-7);
        }
    }
    let err = |position| {
        cartesian_to_geodetic(EarthShape::Wgs84, position)
            .unwrap_err()
            .code
    };
    assert_eq!(err([0.; 3]), ErrorCode::InvalidFrame);
    assert_eq!(err([f64::MAX, f64::MAX, 0.]), ErrorCode::OutOfRange);
    assert_eq!(err([f64::INFINITY, 0., 0.]), ErrorCode::InvalidPayload);
    for input in [
        Geodetic {
            latitude_deg: 90.001,
            longitude_deg: 0.,
            height_m: 0.,
        },
        Geodetic {
            latitude_deg: 0.,
            longitude_deg: 180.001,
            height_m: 0.,
        },
        Geodetic {
            latitude_deg: 0.,
            longitude_deg: 0.,
            height_m: 100_001.,
        },
    ] {
        assert_eq!(
            geodetic_to_cartesian(EarthShape::Sphere, input)
                .unwrap_err()
                .code,
            ErrorCode::OutOfRange
        );
    }
}

fn spin_time(seconds: f64) -> SimulationTime {
    SimulationTime {
        version: VERSION,
        seconds,
        epoch_id: EARTH_SPIN_EPOCH.into(),
        scale: TimeScale::Simulation,
        valid_seconds: Interval {
            min: 0.,
            max: 604_801.,
            min_inclusive: true,
            max_inclusive: true,
        },
        output_seq: WireUint::new(0).unwrap(),
        event_seq: WireUint::new(0).unwrap(),
    }
}

#[test]
fn nominal_spin_uses_an_instantaneous_synthetic_frame_and_keeps_its_time_scope() {
    let rate = 7.292115e-5;
    let time = spin_time(FRAC_PI_2 / rate);
    let sample = earth_spin(&time).unwrap();
    close(sample.angle_rad, FRAC_PI_2, 1e-14);
    close(sample.period_seconds, TAU / rate, 1e-9);
    assert_eq!(
        sample.orientation_at_time.source_frame_id,
        "education-spin-fixed"
    );
    assert_eq!(
        sample.orientation_at_time.target_frame_id,
        "education-spin-inertial"
    );
    let orientation = sample.orientation_at_time.orientation;
    close(orientation[0], std::f64::consts::FRAC_1_SQRT_2, 1e-14);
    close(orientation[3], std::f64::consts::FRAC_1_SQRT_2, 1e-14);
    assert_eq!(orientation[1..3], [0., 0.]);
    assert_eq!(sample.orientation_at_time.valid_seconds.min, time.seconds);
    assert_eq!(sample.orientation_at_time.valid_seconds.max, time.seconds);
    assert!(
        sample
            .orientation_at_time
            .at("education-spin-fixed", "education-spin-inertial", &time)
            .is_ok()
    );
    assert!(
        sample
            .orientation_at_time
            .at(
                "education-spin-fixed",
                "education-spin-inertial",
                &spin_time(0.)
            )
            .is_err()
    );
    let period_angle = earth_spin(&spin_time(TAU / rate)).unwrap().angle_rad;
    assert!(period_angle.min(TAU - period_angle) <= 1e-14);
    assert!(earth_spin(&spin_time(604_800.)).is_ok());
    for outside in [-1., 604_801.] {
        assert!(earth_spin(&spin_time(outside)).is_err());
    }
    let utc = SimulationTime {
        scale: TimeScale::Utc,
        ..spin_time(0.)
    };
    assert_eq!(earth_spin(&utc).unwrap_err().code, ErrorCode::TimeMismatch);
    let wrong_epoch = SimulationTime {
        epoch_id: "reference-wgs84-fixed".into(),
        ..spin_time(0.)
    };
    assert_eq!(
        earth_spin(&wrong_epoch).unwrap_err().code,
        ErrorCode::TimeMismatch
    );
}

fn virtual_profile() -> VirtualProfile {
    VirtualProfile {
        version: 1,
        id: "virtual.lesson".into(),
        name: "Fictional lab".into(),
        description: String::new(),
        radius_m: 1234.,
        surface_gravity_m_per_s2: 5.,
        weather: Weather::CloudyIllustration,
        atmosphere: VirtualAtmosphere::IdealGas {
            gas_constant_j_per_kg_k: 300.,
            rows: vec![AtmosphereRow {
                height_m: 0.,
                temperature_k: 250.,
                pressure_pa: 75_000.,
                density_kg_per_m3: 1.,
            }],
        },
    }
}

#[test]
fn virtual_atmosphere_validates_bounded_discrete_si_rows() {
    let mut profile = virtual_profile();
    let summary = profile.validate().unwrap();
    assert_eq!(summary.rows, 1);
    assert_eq!(summary.available_heights_m.unwrap().max, 0.);
    for edit in [
        |row: &mut AtmosphereRow| row.temperature_k = 0.,
        |row: &mut AtmosphereRow| row.pressure_pa = f64::INFINITY,
        |row: &mut AtmosphereRow| row.density_kg_per_m3 = 0.99,
    ] {
        let mut invalid = profile.clone();
        if let VirtualAtmosphere::IdealGas { rows, .. } = &mut invalid.atmosphere {
            edit(&mut rows[0]);
        }
        assert!(invalid.validate().is_err());
    }
    if let VirtualAtmosphere::IdealGas { rows, .. } = &mut profile.atmosphere {
        rows.push(rows[0].clone());
    }
    assert_eq!(
        profile.validate().unwrap_err().code,
        ErrorCode::InvalidSequence
    );
    if let VirtualAtmosphere::IdealGas { rows, .. } = &mut profile.atmosphere {
        rows.resize(MAX_PROFILE_ROWS + 1, rows[0].clone());
    }
    assert_eq!(
        profile.validate().unwrap_err().code,
        ErrorCode::InvalidRange
    );
}

#[test]
fn virtual_vacuum_is_distinct_from_reference_atmosphere_and_weather() {
    let mut profile = virtual_profile();
    profile.atmosphere = VirtualAtmosphere::Vacuum;
    assert!(profile.validate().is_err());
    profile.weather = Weather::Unspecified;
    let summary = profile.validate().unwrap();
    assert_eq!(summary.medium, "vacuum");
    assert!(summary.available_heights_m.is_none());
    profile.id = "earth-standard-atmosphere".into();
    assert_eq!(profile.validate().unwrap_err().code, ErrorCode::InvalidId);
    profile.version = 2;
    assert_eq!(
        profile.validate().unwrap_err().code,
        ErrorCode::UnsupportedVersion
    );
}

#[test]
#[ignore = "run explicitly with a release build for DEV-06 measurement"]
fn measure_atmosphere_lookup() {
    let input = altitude(AltitudeKind::Geometric, 10., "km");
    black_box(atmosphere(&input).unwrap());
    let mut ns_per_call = [0u128; 5];
    for ns in &mut ns_per_call {
        let start = Instant::now();
        for _ in 0..5_000 {
            black_box(atmosphere(black_box(&input)).unwrap());
        }
        *ns = start.elapsed().as_nanos() / 5_000;
    }
    ns_per_call.sort_unstable();
    println!("offline geometric 10 km atmosphere ns/lookup (5 x 5000) {ns_per_call:?}");
}
