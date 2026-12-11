//! Versioned scientific values shared across the CPU and TypeScript boundaries.
mod validation;
mod wire;

use serde::{Deserialize, Deserializer, Serialize};
pub use validation::{Direction, MessageSequence};
pub use wire::*;

pub type ContractResult<T> = Result<T, Fault>;

/// Sequence numbers survive a round-trip through JavaScript Number.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "f64", into = "f64")]
pub struct WireUint(u64);

impl WireUint {
    pub fn new(value: u64) -> Option<Self> {
        (value <= MAX_SEQUENCE).then_some(Self(value))
    }

    pub const fn get(self) -> u64 {
        self.0
    }
}

impl TryFrom<f64> for WireUint {
    type Error = &'static str;

    fn try_from(value: f64) -> Result<Self, Self::Error> {
        if !(0.0..=MAX_SEQUENCE as f64).contains(&value) || value.fract() != 0.0 {
            return Err("expected an exactly representable unsigned integer");
        }
        Ok(Self(value as u64))
    }
}

impl From<WireUint> for f64 {
    fn from(value: WireUint) -> Self {
        value.0 as f64
    }
}

fn deserialize_some<'de, D, T>(deserializer: D) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    T::deserialize(deserializer).map(Some)
}

impl Fault {
    pub fn new(code: ErrorCode, field: &str) -> Self {
        Self {
            code,
            field: Some(field.into()),
        }
    }
}

impl std::fmt::Display for Fault {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}", self.code)?;
        if let Some(field) = &self.field {
            write!(f, " ({field})")?;
        }
        Ok(())
    }
}

impl std::error::Error for Fault {}

/// Strict JSON boundary. Separate version dispatch from shape and semantic validation.
fn decode<T: serde::de::DeserializeOwned>(text: &str, version_key: &str) -> ContractResult<T> {
    if text.len() > TEXT_BYTES {
        return Err(Fault::new(ErrorCode::LimitExceeded, "$"));
    }
    let header: serde_json::Value =
        serde_json::from_str(text).map_err(|_| Fault::new(ErrorCode::InvalidPayload, "$"))?;
    if !header.is_object() {
        return Err(Fault::new(ErrorCode::InvalidPayload, "$"));
    }
    let version = header
        .get(version_key)
        .and_then(serde_json::Value::as_f64)
        .ok_or_else(|| Fault::new(ErrorCode::InvalidPayload, "$"))?;
    validation::version(version, version_key)?;
    serde_json::from_str(text).map_err(|_| Fault::new(ErrorCode::InvalidPayload, "$"))
}

fn encode<T: Serialize>(value: &T) -> ContractResult<String> {
    let text =
        serde_json::to_string(value).map_err(|_| Fault::new(ErrorCode::InvalidPayload, "$"))?;
    if text.len() > TEXT_BYTES {
        return Err(Fault::new(ErrorCode::LimitExceeded, "$"));
    }
    Ok(text)
}

macro_rules! json_boundary {
    ($type:ty, $key:literal) => {
        impl $type {
            pub fn from_json(text: &str) -> ContractResult<Self> {
                let value: Self = decode(text, $key)?;
                value.validate()?;
                Ok(value)
            }

            pub fn to_json(&self) -> ContractResult<String> {
                self.validate()?;
                encode(self)
            }
        }
    };
}

json_boundary!(ScienceState, "version");
json_boundary!(SimulationTime, "version");
json_boundary!(FrameDefinition, "version");
json_boundary!(FrameTransform, "version");
json_boundary!(WorkerMessage, "protocolVersion");
json_boundary!(InputField, "version");
