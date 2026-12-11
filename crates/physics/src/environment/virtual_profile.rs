use rocket_contracts::{ContractResult, ErrorCode, Fault, Interval, Verification};
use serde::{Deserialize, Serialize};

use super::{EnvironmentKind, ModelMetadata, bounded, interval};

pub const MAX_PROFILE_ROWS: usize = 32;
pub(crate) const RADIUS_RANGE: (f64, f64) = (1.0, 1e9);
pub(crate) const GRAVITY_RANGE: (f64, f64) = (0.0, 100.0);
pub(crate) const GAS_CONSTANT_RANGE: (f64, f64) = (1.0, 1e4);
pub(crate) const HEIGHT_RANGE: (f64, f64) = (0.0, 1e6);
pub(crate) const TEMPERATURE_RANGE: (f64, f64) = (1.0, 10_000.0);
pub(crate) const PRESSURE_RANGE: (f64, f64) = (1e-9, 1e9);
pub(crate) const DENSITY_RANGE: (f64, f64) = (1e-15, 1e5);
const IDEAL_GAS_RELATIVE_TOLERANCE: f64 = 1e-6;

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Weather {
    Unspecified,
    ClearIllustration,
    CloudyIllustration,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AtmosphereRow {
    pub height_m: f64,
    pub temperature_k: f64,
    pub pressure_pa: f64,
    pub density_kg_per_m3: f64,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum VirtualAtmosphere {
    Vacuum,
    IdealGas {
        gas_constant_j_per_kg_k: f64,
        rows: Vec<AtmosphereRow>,
    },
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VirtualProfile {
    pub version: u16,
    pub id: String,
    pub name: String,
    pub description: String,
    pub radius_m: f64,
    pub surface_gravity_m_per_s2: f64,
    pub weather: Weather,
    pub atmosphere: VirtualAtmosphere,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VirtualSummary {
    pub model: ModelMetadata,
    pub profile_id: String,
    pub profile_version: u16,
    pub radius_m: f64,
    pub surface_gravity_m_per_s2: f64,
    pub weather: Weather,
    pub medium: &'static str,
    pub rows: usize,
    pub available_heights_m: Option<Interval>,
}

impl VirtualProfile {
    pub fn validate(&self) -> ContractResult<VirtualSummary> {
        self.validate_fields(false)
    }

    pub(crate) fn validate_fields(&self, indexed: bool) -> ContractResult<VirtualSummary> {
        if self.version != 1 {
            return Err(Fault::new(ErrorCode::UnsupportedVersion, "profile.version"));
        }
        let valid_id = self.id.strip_prefix("virtual.").is_some_and(|suffix| {
            !suffix.is_empty()
                && self.id.len() <= 64
                && suffix.as_bytes()[0].is_ascii_alphanumeric()
                && suffix
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'_' | b'-'))
        });
        if !valid_id {
            return Err(Fault::new(ErrorCode::InvalidId, "profile.id"));
        }
        if self.name.trim().is_empty() || !valid_text(&self.name, 128) {
            return Err(Fault::new(
                ErrorCode::InvalidPayload,
                if indexed {
                    "profile.name"
                } else {
                    "profile.text"
                },
            ));
        }
        if !valid_text(&self.description, 512) {
            return Err(Fault::new(
                ErrorCode::InvalidPayload,
                if indexed {
                    "profile.description"
                } else {
                    "profile.text"
                },
            ));
        }
        check(self.radius_m, RADIUS_RANGE, "profile.radiusM")?;
        check(
            self.surface_gravity_m_per_s2,
            GRAVITY_RANGE,
            "profile.surfaceGravity",
        )?;
        let (medium, rows, available_heights_m) = match &self.atmosphere {
            VirtualAtmosphere::Vacuum => {
                if self.weather != Weather::Unspecified {
                    return Err(Fault::new(
                        ErrorCode::InvalidPayload,
                        "profile.vacuumWeather",
                    ));
                }
                ("vacuum", 0, None)
            }
            VirtualAtmosphere::IdealGas {
                gas_constant_j_per_kg_k,
                rows,
            } => {
                let r = check(
                    *gas_constant_j_per_kg_k,
                    GAS_CONSTANT_RANGE,
                    "profile.gasConstant",
                )?;
                if rows.is_empty() || rows.len() > MAX_PROFILE_ROWS {
                    return Err(Fault::new(ErrorCode::InvalidRange, "profile.rows"));
                }
                let mut previous = None;
                for (index, row) in rows.iter().enumerate() {
                    let issue = |code, suffix| {
                        let field = if indexed {
                            format!("rows.{index}.{suffix}")
                        } else {
                            format!("profile.row.{suffix}")
                        };
                        Fault::new(code, &field)
                    };
                    for (value, range, field) in [
                        (row.height_m, HEIGHT_RANGE, "height"),
                        (row.temperature_k, TEMPERATURE_RANGE, "temperature"),
                        (row.pressure_pa, PRESSURE_RANGE, "pressure"),
                        (row.density_kg_per_m3, DENSITY_RANGE, "density"),
                    ] {
                        check(value, range, field).map_err(|fault| issue(fault.code, field))?;
                    }
                    if previous.is_some_and(|height| row.height_m <= height) {
                        return Err(issue(ErrorCode::InvalidSequence, "height"));
                    }
                    let predicted = row.density_kg_per_m3 * r * row.temperature_k;
                    if (predicted - row.pressure_pa).abs()
                        > IDEAL_GAS_RELATIVE_TOLERANCE * row.pressure_pa
                    {
                        return Err(issue(ErrorCode::InvalidPayload, "idealGas"));
                    }
                    previous = Some(row.height_m);
                }
                (
                    "idealGas",
                    rows.len(),
                    Some(interval(rows[0].height_m, rows[rows.len() - 1].height_m)),
                )
            }
        };
        Ok(VirtualSummary {
            model: ModelMetadata {
                environment_id: "virtual-environment",
                model_id: "environment.virtual-profile",
                model_version: 1,
                kind: EnvironmentKind::Virtual,
                data_version: "synthetic-profile-v1",
                source: "user-declared",
                scope: "Discrete fictional SI inputs and consistency checking",
                limitations: "No regional atmosphere, interpolation, hydrostatic prediction or weather simulation.",
                frame_id: "virtual-surface-column",
                time_basis: "static-fictional",
                units: &["m", "m/s^2", "K", "Pa", "kg/m^3", "J/(kg*K)"],
                approximate: true,
                verification: Verification::Limited,
            },
            profile_id: self.id.clone(),
            profile_version: self.version,
            radius_m: self.radius_m,
            surface_gravity_m_per_s2: self.surface_gravity_m_per_s2,
            weather: self.weather,
            medium,
            rows,
            available_heights_m,
        })
    }
}

fn valid_text(text: &str, max: usize) -> bool {
    text.len() <= max && !text.chars().any(char::is_control)
}

fn check(value: f64, range: (f64, f64), field: &str) -> ContractResult<f64> {
    bounded(value, range.0, range.1, field)
}
