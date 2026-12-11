//! Independent reference and fictional environments. No integration or external data I/O.

mod atmosphere;
pub(crate) mod geography;
pub(crate) mod virtual_profile;

pub(crate) use atmosphere::ATMOSPHERE_MODEL;
pub use atmosphere::{
    Altitude, AltitudeKind, AtmosphereSample, GEOMETRIC_MAX_M, GEOPOTENTIAL_MAX_M, Layers, Region,
    ThermalSegment, altitude_input, atmosphere, layers,
};
pub use geography::{
    EARTH_SPIN_EPOCH, EarthShape, Geodetic, GeographicSample, SpinSample, cartesian_to_geodetic,
    earth_spin, geodetic_to_cartesian,
};
pub use virtual_profile::{
    AtmosphereRow, MAX_PROFILE_ROWS, VirtualAtmosphere, VirtualProfile, VirtualSummary, Weather,
};

use rocket_contracts::{ContractResult, ErrorCode, Fault, Interval, SimulationTime, Verification};
use serde::{Deserialize, Serialize};

pub const ENVIRONMENT_VERSION: u16 = 1;
pub const MAX_ENVIRONMENT_INPUT_BYTES: usize = 8192;
pub const MAX_ENVIRONMENT_OUTPUT_BYTES: usize = 4096;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum EnvironmentKind {
    StandardReference,
    Virtual,
    Observation,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelMetadata {
    pub environment_id: &'static str,
    pub model_id: &'static str,
    pub model_version: u16,
    pub kind: EnvironmentKind,
    pub data_version: &'static str,
    pub source: &'static str,
    pub scope: &'static str,
    pub limitations: &'static str,
    pub frame_id: &'static str,
    pub time_basis: &'static str,
    pub units: &'static [&'static str],
    pub approximate: bool,
    pub verification: Verification,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Request {
    pub version: u16,
    pub body: Query,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Query {
    Atmosphere {
        altitude: Altitude,
    },
    Layers,
    GeodeticToCartesian {
        surface: EarthShape,
        coordinate: Geodetic,
    },
    CartesianToGeodetic {
        surface: EarthShape,
        position_m: [f64; 3],
    },
    EarthSpin {
        time: SimulationTime,
    },
    ValidateVirtual {
        profile: VirtualProfile,
    },
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "sample", rename_all = "camelCase")]
pub enum Sample {
    Atmosphere(AtmosphereSample),
    Layers(Layers),
    GeodeticToCartesian(GeographicSample),
    CartesianToGeodetic(GeographicSample),
    EarthSpin(SpinSample),
    ValidateVirtual(VirtualSummary),
}

impl Request {
    pub fn evaluate(&self) -> ContractResult<Sample> {
        if self.version != ENVIRONMENT_VERSION {
            return Err(Fault::new(
                ErrorCode::UnsupportedVersion,
                "environment.version",
            ));
        }
        match &self.body {
            Query::Atmosphere { altitude } => atmosphere(altitude).map(Sample::Atmosphere),
            Query::Layers => Ok(Sample::Layers(layers())),
            Query::GeodeticToCartesian {
                surface,
                coordinate,
            } => geodetic_to_cartesian(*surface, *coordinate).map(Sample::GeodeticToCartesian),
            Query::CartesianToGeodetic {
                surface,
                position_m,
            } => cartesian_to_geodetic(*surface, *position_m).map(Sample::CartesianToGeodetic),
            Query::EarthSpin { time } => earth_spin(time).map(Sample::EarthSpin),
            Query::ValidateVirtual { profile } => profile.validate().map(Sample::ValidateVirtual),
        }
    }
}

fn bounded(x: f64, min: f64, max: f64, field: &str) -> ContractResult<f64> {
    if !x.is_finite() {
        Err(Fault::new(ErrorCode::InvalidPayload, field))
    } else if !(min..=max).contains(&x) {
        Err(Fault::new(ErrorCode::OutOfRange, field))
    } else {
        Ok(x)
    }
}

fn interval(min: f64, max: f64) -> Interval {
    Interval {
        min,
        max,
        min_inclusive: true,
        max_inclusive: true,
    }
}
