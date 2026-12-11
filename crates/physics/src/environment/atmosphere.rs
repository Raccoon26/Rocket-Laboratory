use std::sync::OnceLock;

use rocket_contracts::{ContractResult, ErrorCode, InputField, Interval, VERSION, Verification};
use serde::{Deserialize, Serialize};

use super::{EnvironmentKind, ModelMetadata, interval};

// NOAA-S/T 76-1562, Part 1 and Table 4. Nominal atmosphere, SI values.
const RADIUS_M: f64 = 6_356_766.0;
const G0: f64 = 9.80665;
const R: f64 = 8314.32 / 28.9644;
const HEIGHTS: [f64; 7] = [
    0.0, 11_000.0, 20_000.0, 32_000.0, 47_000.0, 51_000.0, 71_000.0,
];
const TEMPERATURES: [f64; 7] = [288.15, 216.65, 216.65, 228.65, 270.65, 270.65, 214.65];
const LAPSE: [f64; 7] = [-0.0065, 0.0, 0.001, 0.0028, 0.0, -0.0028, -0.002];
pub const GEOMETRIC_MAX_M: f64 = 80_000.0;
pub const GEOPOTENTIAL_MAX_M: f64 = RADIUS_M * GEOMETRIC_MAX_M / (RADIUS_M + GEOMETRIC_MAX_M);

pub const ATMOSPHERE_MODEL: ModelMetadata = ModelMetadata {
    environment_id: "earth-standard-atmosphere",
    model_id: "environment.ussa1976-lower",
    model_version: 1,
    kind: EnvironmentKind::StandardReference,
    data_version: "NOAA-S/T-76-1562",
    source: "https://ntrs.nasa.gov/citations/19770009539",
    scope: "Stationary dry reference; sea level to 80 km geometric altitude, inclusive",
    limitations: "No observed weather, humidity or extrapolation. Thermosphere and exosphere are descriptive only.",
    frame_id: "ussa1976-sea-level-column",
    time_basis: "static-reference",
    units: &["m", "K", "Pa", "kg/m^3"],
    approximate: true,
    verification: Verification::Limited,
};

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AltitudeKind {
    Geometric,
    Geopotential,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Altitude {
    pub basis: AltitudeKind,
    pub value: f64,
    pub unit: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Region {
    Troposphere,
    Stratosphere,
    Mesosphere,
    Thermosphere,
    Exosphere,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThermalSegment {
    pub index: usize,
    pub base_geopotential_m: f64,
    pub top_geopotential_m: f64,
    pub region: Region,
    pub gradient_k_per_m: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Layers {
    pub model: ModelMetadata,
    pub supported_geometric_m: Interval,
    pub segments: [ThermalSegment; 7],
    pub overview_only: [Region; 2],
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AtmosphereSample {
    pub model: ModelMetadata,
    pub geometric_m: f64,
    pub geopotential_m: f64,
    pub segment: ThermalSegment,
    pub temperature_k: f64,
    pub pressure_pa: f64,
    pub density_kg_per_m3: f64,
}

pub fn altitude_input(basis: AltitudeKind) -> InputField {
    let (id, maximum) = match basis {
        AltitudeKind::Geometric => ("geometric-altitude", GEOMETRIC_MAX_M),
        AltitudeKind::Geopotential => ("geopotential-altitude", GEOPOTENTIAL_MAX_M),
    };
    InputField {
        version: VERSION,
        field_id: id.into(),
        label_key: format!("environment.{id}"),
        unit: "m".into(),
        display_units: vec!["m".into(), "km".into()],
        dimension: [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
        default_value: 0.0,
        range: interval(0.0, maximum),
        error_codes: vec![
            ErrorCode::InvalidUnit,
            ErrorCode::InvalidPayload,
            ErrorCode::OutOfRange,
        ],
        warning_codes: Vec::new(),
        model_id: ATMOSPHERE_MODEL.model_id.into(),
        verification: Verification::Limited,
    }
}

fn segment(i: usize) -> ThermalSegment {
    ThermalSegment {
        index: i,
        base_geopotential_m: HEIGHTS[i],
        top_geopotential_m: HEIGHTS.get(i + 1).copied().unwrap_or(GEOPOTENTIAL_MAX_M),
        region: match i {
            0 => Region::Troposphere,
            1..=3 => Region::Stratosphere,
            _ => Region::Mesosphere,
        },
        gradient_k_per_m: LAPSE[i],
    }
}

pub fn layers() -> Layers {
    Layers {
        model: ATMOSPHERE_MODEL,
        supported_geometric_m: interval(0.0, GEOMETRIC_MAX_M),
        segments: std::array::from_fn(segment),
        overview_only: [Region::Thermosphere, Region::Exosphere],
    }
}

fn ratio(i: usize, dh: f64) -> f64 {
    let gradient = LAPSE[i];
    let temperature = TEMPERATURES[i];
    if gradient == 0.0 {
        (-G0 * dh / (R * temperature)).exp()
    } else {
        (-G0 / (R * gradient) * (gradient * dh / temperature).ln_1p()).exp()
    }
}

fn bases() -> &'static [f64; 7] {
    static PRESSURES: OnceLock<[f64; 7]> = OnceLock::new();
    PRESSURES.get_or_init(|| {
        let mut pressures = [101_325.0; 7];
        for i in 1..pressures.len() {
            pressures[i] = pressures[i - 1] * ratio(i - 1, HEIGHTS[i] - HEIGHTS[i - 1]);
        }
        pressures
    })
}

pub fn atmosphere(altitude: &Altitude) -> ContractResult<AtmosphereSample> {
    let metres = altitude_input(altitude.basis).value_in_si(altitude.value, &altitude.unit)?;
    let (geometric_m, geopotential_m) = match altitude.basis {
        AltitudeKind::Geometric => (metres, RADIUS_M * metres / (RADIUS_M + metres)),
        AltitudeKind::Geopotential => (RADIUS_M * metres / (RADIUS_M - metres), metres),
    };
    // Exact geopotential joins belong to the upper segment. The pressure bases carry continuity.
    let i = HEIGHTS
        .partition_point(|boundary| *boundary <= geopotential_m)
        .saturating_sub(1);
    let dh = geopotential_m - HEIGHTS[i];
    let temperature_k = TEMPERATURES[i] + LAPSE[i] * dh;
    let pressure_pa = bases()[i] * ratio(i, dh);
    let density_kg_per_m3 = pressure_pa / (R * temperature_k);
    Ok(AtmosphereSample {
        model: ATMOSPHERE_MODEL,
        geometric_m,
        geopotential_m,
        segment: segment(i),
        temperature_k,
        pressure_pa,
        density_kg_per_m3,
    })
}
