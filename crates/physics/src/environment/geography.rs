use std::f64::consts::TAU;

use rocket_contracts::{
    Axis, ContractResult, ErrorCode, Fault, FrameDefinition, FrameTransform, SimulationTime,
    TimeScale, VERSION, Verification,
};
use rocket_math::{Quaternion, Vector3};
use serde::{Deserialize, Serialize};

use super::{EnvironmentKind, ModelMetadata, bounded, interval};

// NGA.STND.0036_1.0.0_WGS84. The sphere uses the arithmetic mean radius (2a+b)/3.
const A_M: f64 = 6_378_137.0;
const F: f64 = 1.0 / 298.257223563;
const B_M: f64 = A_M * (1.0 - F);
pub(crate) const MIN_HEIGHT_M: f64 = -10_000.0;
pub(crate) const MAX_HEIGHT_M: f64 = 100_000.0;
pub(crate) const MAX_LATITUDE_DEG: f64 = 90.0;
pub(crate) const MAX_LONGITUDE_DEG: f64 = 180.0;
const HEIGHT_ROUNDOFF_M: f64 = 1e-7;
const OMEGA_RAD_PER_S: f64 = 7.292115e-5;
pub(crate) const MAX_SPIN_SECONDS: f64 = 604_800.0;
pub const EARTH_SPIN_EPOCH: &str = "education-spin-zero-v1";
const NGA: &str = "https://earth-info.nga.mil/?action=wgs84&dir=wgs84";
const EARTH_FIXED: &str = "education-spin-fixed";
const INERTIAL: &str = "education-spin-inertial";

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum EarthShape {
    Wgs84,
    Sphere,
}

impl EarthShape {
    fn parameters(self) -> (f64, f64, f64) {
        match self {
            Self::Wgs84 => (A_M, B_M, F),
            Self::Sphere => {
                let r = (2.0 * A_M + B_M) / 3.0;
                (r, r, 0.0)
            }
        }
    }

    pub(crate) fn metadata(self) -> ModelMetadata {
        let (frame_id, data_version, scope, approximate) = match self {
            Self::Wgs84 => (
                "reference-wgs84-fixed",
                "NGA.STND.0036_1.0.0_WGS84",
                "WGS84 ellipsoid geometry; ellipsoidal heights from -10 to 100 km",
                false,
            ),
            Self::Sphere => (
                "reference-mean-sphere-fixed",
                "NGA.WGS84-mean-radius-v1",
                "Mean-radius sphere comparison; radial heights from -10 to 100 km",
                true,
            ),
        };
        ModelMetadata {
            environment_id: "earth-reference-geometry",
            model_id: "environment.earth-shape",
            model_version: 1,
            kind: EnvironmentKind::StandardReference,
            data_version,
            source: NGA,
            scope,
            limitations: "Static shape only; no geoid height, surveying epoch, terrain or Earth-orientation conversion.",
            frame_id,
            time_basis: "static-geometry",
            units: &["deg", "m"],
            approximate,
            verification: Verification::Limited,
        }
    }
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Geodetic {
    pub latitude_deg: f64,
    pub longitude_deg: f64,
    pub height_m: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeographicSample {
    pub model: ModelMetadata,
    pub surface: EarthShape,
    pub frame: FrameDefinition,
    pub coordinate: Geodetic,
    pub position_m: [f64; 3],
    pub equatorial_radius_m: f64,
    pub polar_radius_m: f64,
    pub flattening: f64,
}

fn longitude(value: f64) -> f64 {
    if value == 180.0 {
        -180.0
    } else if value == 0.0 {
        0.0
    } else {
        value
    }
}

fn sample(surface: EarthShape, coordinate: Geodetic, position_m: [f64; 3]) -> GeographicSample {
    let model = surface.metadata();
    let frame = FrameDefinition {
        version: VERSION,
        frame_id: model.frame_id.into(),
        origin_id: "reference-earth-center".into(),
        reference_frame_id: None,
        axes: [Axis::X, Axis::Y, Axis::Z],
        handedness: "right".into(),
        position_unit: "m".into(),
    };
    let (equatorial_radius_m, polar_radius_m, flattening) = surface.parameters();
    GeographicSample {
        model,
        surface,
        frame,
        coordinate,
        position_m,
        equatorial_radius_m,
        polar_radius_m,
        flattening,
    }
}

pub fn geodetic_to_cartesian(
    surface: EarthShape,
    coordinate: Geodetic,
) -> ContractResult<GeographicSample> {
    let latitude_deg = bounded(
        coordinate.latitude_deg,
        -MAX_LATITUDE_DEG,
        MAX_LATITUDE_DEG,
        "latitudeDeg",
    )?;
    let longitude_deg = longitude(bounded(
        coordinate.longitude_deg,
        -MAX_LONGITUDE_DEG,
        MAX_LONGITUDE_DEG,
        "longitudeDeg",
    )?);
    let height_m = bounded(coordinate.height_m, MIN_HEIGHT_M, MAX_HEIGHT_M, "heightM")?;
    let (a, b, f) = surface.parameters();
    let at_pole = latitude_deg.abs() == 90.0;
    let position = if at_pole {
        [0.0, 0.0, (b + height_m).copysign(latitude_deg)]
    } else {
        let (sin_lat, cos_lat) = latitude_deg.to_radians().sin_cos();
        let (sin_lon, cos_lon) = longitude_deg.to_radians().sin_cos();
        let e2 = f * (2.0 - f);
        let n = a / (1.0 - e2 * sin_lat * sin_lat).sqrt();
        let p = (n + height_m) * cos_lat;
        [
            p * cos_lon,
            p * sin_lon,
            (n * (1.0 - e2) + height_m) * sin_lat,
        ]
    };
    Ok(sample(
        surface,
        Geodetic {
            latitude_deg,
            longitude_deg: if at_pole { 0.0 } else { longitude_deg },
            height_m,
        },
        position,
    ))
}

pub fn cartesian_to_geodetic(
    surface: EarthShape,
    position_m: [f64; 3],
) -> ContractResult<GeographicSample> {
    let [x, y, z] = position_m;
    if !position_m.into_iter().all(f64::is_finite) {
        return Err(Fault::new(ErrorCode::InvalidPayload, "positionM"));
    }
    let (a, b, f) = surface.parameters();
    let p = x.hypot(y);
    let radius = p.hypot(z);
    if radius == 0.0 {
        return Err(Fault::new(ErrorCode::InvalidFrame, "earthCenter"));
    }
    if radius < b + MIN_HEIGHT_M - HEIGHT_ROUNDOFF_M
        || radius > a + MAX_HEIGHT_M + HEIGHT_ROUNDOFF_M
    {
        return Err(Fault::new(ErrorCode::OutOfRange, "heightM"));
    }
    let (latitude_deg, longitude_deg, h) = if p == 0.0 {
        (90.0_f64.copysign(z), 0.0, z.abs() - b)
    } else {
        let e2 = f * (2.0 - f);
        let mut lat = z.atan2(p * (1.0 - e2));
        let mut converged = false;
        for _ in 0..12 {
            let sin = lat.sin();
            let n = a / (1.0 - e2 * sin * sin).sqrt();
            let next = (z + e2 * n * sin).atan2(p);
            let difference = (next - lat).abs();
            lat = next;
            if difference <= 2e-15 {
                converged = true;
                break;
            }
        }
        if !converged {
            return Err(Fault::new(ErrorCode::NumericError, "geodeticConvergence"));
        }
        let (sin, cos) = lat.sin_cos();
        (
            lat.to_degrees(),
            longitude(y.atan2(x).to_degrees()),
            p * cos + z * sin - a * (1.0 - e2 * sin * sin).sqrt(),
        )
    };
    // Subtracting the surface radius loses a few nanometres. Keep inclusive boundaries reversible.
    let height_m = bounded(
        h,
        MIN_HEIGHT_M - HEIGHT_ROUNDOFF_M,
        MAX_HEIGHT_M + HEIGHT_ROUNDOFF_M,
        "heightM",
    )?
    .clamp(MIN_HEIGHT_M, MAX_HEIGHT_M);
    Ok(sample(
        surface,
        Geodetic {
            latitude_deg,
            longitude_deg,
            height_m,
        },
        position_m,
    ))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpinSample {
    pub model: ModelMetadata,
    pub time: SimulationTime,
    pub angle_rad: f64,
    pub nominal_rate_rad_per_s: f64,
    pub period_seconds: f64,
    pub orientation_at_time: FrameTransform,
}

pub fn earth_spin(time: &SimulationTime) -> ContractResult<SpinSample> {
    time.validate()?;
    if time.scale != TimeScale::Simulation || time.epoch_id != EARTH_SPIN_EPOCH {
        return Err(Fault::new(ErrorCode::TimeMismatch, "spinEpoch"));
    }
    let seconds = bounded(time.seconds, 0.0, MAX_SPIN_SECONDS, "spinSeconds")?;
    let angle_rad = (seconds * OMEGA_RAD_PER_S).rem_euclid(TAU);
    let orientation =
        Quaternion::from_axis_angle(Vector3::new([0.0, 0.0, 1.0]).expect("unit axis"), angle_rad)
            .map_err(|_| Fault::new(ErrorCode::NumericError, "orientation"))?
            .components();
    Ok(SpinSample {
        model: ModelMetadata {
            environment_id: "earth-spin-lesson",
            model_id: "environment.nominal-earth-spin",
            model_version: 1,
            kind: EnvironmentKind::StandardReference,
            data_version: "NGA.WGS84-nominal-spin-v1",
            source: NGA,
            scope: "Uniform right-handed rotation about +Z, 0 to 7 simulation days from alignment",
            limitations: "Synthetic frames only; no UTC/UT1 conversion, Earth orientation parameters, precession or nutation.",
            frame_id: EARTH_FIXED,
            time_basis: "simulation-seconds-from-alignment",
            units: &["rad", "rad/s", "s"],
            approximate: true,
            verification: Verification::Limited,
        },
        time: time.clone(),
        angle_rad,
        nominal_rate_rad_per_s: OMEGA_RAD_PER_S,
        period_seconds: TAU / OMEGA_RAD_PER_S,
        orientation_at_time: FrameTransform {
            version: VERSION,
            source_frame_id: EARTH_FIXED.into(),
            target_frame_id: INERTIAL.into(),
            epoch_id: time.epoch_id.clone(),
            scale: TimeScale::Simulation,
            valid_seconds: interval(seconds, seconds),
            translation_m: [0.0; 3],
            orientation,
        },
    })
}
