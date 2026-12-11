//! Bounded, canonical inputs for the existing standalone education profiles.
mod profiles;

use rocket_contracts::{ContractResult, ErrorCode, Fault, InputField, Verification};
use serde::{Deserialize, Serialize};

use crate::{Fixture, Model, environment};

pub const INPUT_VERSION: u16 = 1;
pub const INPUT_BYTES: usize = 8192;
pub const INPUT_REPLY_BYTES: usize = 8192;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Profile {
    ConstantForce,
    LinearDamping,
    FreeRotor,
    GravityPair,
    CircularOrbit,
    EllipticOrbit,
    GeometricAtmosphere,
    GeopotentialAtmosphere,
    Wgs84,
    Sphere,
    EarthSpin,
    VirtualVacuum,
    VirtualGas,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub profile: Profile,
    pub model_id: &'static str,
    pub model_version: u16,
    pub verification: Verification,
    pub purpose: &'static str,
    pub scope: &'static str,
    pub executable: bool,
    pub fields: Vec<InputField>,
    pub row_fields: Vec<InputField>,
    pub max_rows: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Value {
    pub field_id: String,
    pub unit: String,
    pub value: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VirtualDetails {
    pub id: String,
    pub name: String,
    pub description: String,
    pub weather: environment::Weather,
    pub rows: Vec<environment::AtmosphereRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Snapshot {
    pub version: u16,
    pub profile: Profile,
    pub model_id: String,
    pub model_version: u16,
    pub fields: Vec<Value>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_details"
    )]
    pub virtual_details: Option<VirtualDetails>,
}

fn present_details<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<VirtualDetails>, D::Error> {
    VirtualDetails::deserialize(deserializer).map(Some)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Accepted {
    pub snapshot: Snapshot,
    pub verification: Verification,
    pub warnings: &'static [&'static str],
}

enum Prepared {
    Education(Model),
    Environment(Box<environment::Sample>),
}

impl Snapshot {
    fn prepare(&self) -> ContractResult<(Catalog, Prepared)> {
        if self.version != INPUT_VERSION {
            return Err(Fault::new(ErrorCode::UnsupportedVersion, "version"));
        }
        let metadata = self.profile.catalog();
        if self.model_id != metadata.model_id {
            return Err(Fault::new(ErrorCode::InvalidId, "modelId"));
        }
        if self.model_version != metadata.model_version {
            return Err(Fault::new(ErrorCode::UnsupportedVersion, "modelVersion"));
        }
        if self.fields.len() > 8 {
            return Err(Fault::new(ErrorCode::LimitExceeded, "fields"));
        }
        for (index, value) in self.fields.iter().enumerate() {
            if self.fields[..index]
                .iter()
                .any(|other| other.field_id == value.field_id)
            {
                return Err(Fault::new(ErrorCode::Duplicate, &value.field_id));
            }
            if !metadata
                .fields
                .iter()
                .any(|field| field.field_id == value.field_id)
            {
                return Err(Fault::new(ErrorCode::InvalidId, "fields"));
            }
        }
        let values = metadata
            .fields
            .iter()
            .map(|field| {
                let value = self
                    .fields
                    .iter()
                    .find(|value| value.field_id == field.field_id)
                    .ok_or_else(|| Fault::new(ErrorCode::InvalidPayload, &field.field_id))?;
                if value.unit != field.unit {
                    return Err(Fault::new(ErrorCode::InvalidUnit, &field.field_id));
                }
                field
                    .value_in_si(value.value, &value.unit)
                    .map_err(|error| Fault::new(error.code, &field.field_id))
            })
            .collect::<ContractResult<Vec<_>>>()?;
        if self.profile.is_virtual() != self.virtual_details.is_some() {
            return Err(Fault::new(ErrorCode::InvalidPayload, "virtualDetails"));
        }
        if self
            .virtual_details
            .as_ref()
            .is_some_and(|details| details.rows.len() > environment::MAX_PROFILE_ROWS)
        {
            return Err(Fault::new(ErrorCode::LimitExceeded, "profile.rows"));
        }
        let value = if let Some(fixture) = self.profile.fixture() {
            Prepared::Education(fixture.configured_model(&values)?)
        } else {
            Prepared::Environment(Box::new(
                self.profile
                    .environment(&values, self.virtual_details.as_ref())?,
            ))
        };
        Ok((metadata, value))
    }

    pub fn validate(&self) -> ContractResult<Accepted> {
        let (metadata, _) = self.prepare()?;
        let mut snapshot = self.clone();
        snapshot.fields.sort_by_key(|value| {
            metadata
                .fields
                .iter()
                .position(|field| field.field_id == value.field_id)
        });
        Ok(Accepted {
            snapshot,
            verification: metadata.verification,
            warnings: &["LIMITED_SCOPE"],
        })
    }

    pub fn model(&self, fixture: Fixture) -> ContractResult<Model> {
        if self.profile.fixture() != Some(fixture) {
            return Err(Fault::new(ErrorCode::InvalidId, "profile"));
        }
        match self.prepare()?.1 {
            Prepared::Education(model) => Ok(model),
            Prepared::Environment(_) => Err(Fault::new(ErrorCode::InvalidId, "profile")),
        }
    }

    pub fn query(&self) -> ContractResult<Box<environment::Sample>> {
        if self.profile.fixture().is_some() {
            return Err(Fault::new(ErrorCode::InvalidId, "profile"));
        }
        match self.prepare()?.1 {
            Prepared::Environment(sample) => Ok(sample),
            Prepared::Education(_) => Err(Fault::new(ErrorCode::InvalidId, "profile")),
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum Command {
    Catalog { profile: Profile },
    Validate { snapshot: Snapshot },
    Query { snapshot: Snapshot },
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "value", rename_all = "camelCase")]
pub enum Reply {
    Catalog(Catalog),
    Accepted(Accepted),
    Sample(Box<environment::Sample>),
}

impl Command {
    pub fn execute(self) -> ContractResult<Reply> {
        match self {
            Self::Catalog { profile } => Ok(Reply::Catalog(profile.catalog())),
            Self::Validate { snapshot } => snapshot.validate().map(Reply::Accepted),
            Self::Query { snapshot } => snapshot.query().map(Reply::Sample),
        }
    }
}
