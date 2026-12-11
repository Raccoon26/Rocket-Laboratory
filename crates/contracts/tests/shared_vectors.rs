use std::collections::BTreeMap;

use rocket_contracts::*;
use rocket_math::{MathError, Tolerance, Vector3, units::Unit};
use serde::Deserialize;
use serde_json::Value;

const FIXTURE: &str = include_str!("../../../tests/fixtures/science-v1.json");

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Time,
    Frame,
    Transform,
    State,
    Field,
    Message,
}

#[derive(Deserialize)]
struct Sample {
    #[serde(rename = "type")]
    kind: Kind,
    value: Value,
}
#[derive(Deserialize)]
struct Case {
    name: String,
    base: String,
    path: Option<String>,
    value: Option<Value>,
    remove: Option<bool>,
    raw: Option<String>,
    error: Option<ErrorCode>,
}
#[derive(Deserialize)]
struct UnitCase {
    value: f64,
    from: String,
    to: String,
    expected: Option<f64>,
    error: Option<ErrorCode>,
}
#[derive(Deserialize)]
struct Step {
    value: Value,
    error: Option<ErrorCode>,
}
#[derive(Deserialize)]
struct SequenceCase {
    direction: String,
    steps: Vec<Step>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Fixture {
    samples: BTreeMap<String, Sample>,
    cases: Vec<Case>,
    normalized_units: Vec<UnitCase>,
    sequences: Vec<SequenceCase>,
}

fn fixture() -> Fixture {
    serde_json::from_str(FIXTURE).unwrap()
}

fn round_trip(kind: &Kind, text: &str) -> ContractResult<String> {
    match kind {
        Kind::Time => SimulationTime::from_json(text)?.to_json(),
        Kind::Frame => FrameDefinition::from_json(text)?.to_json(),
        Kind::Transform => FrameTransform::from_json(text)?.to_json(),
        Kind::State => ScienceState::from_json(text)?.to_json(),
        Kind::Field => InputField::from_json(text)?.to_json(),
        Kind::Message => WorkerMessage::from_json(text)?.to_json(),
    }
}

fn assert_wire_equivalent(actual: &Value, expected: &Value) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) => {
            assert_eq!(a.as_f64().unwrap().to_bits(), b.as_f64().unwrap().to_bits());
        }
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len());
            for (left, right) in a.iter().zip(b) {
                assert_wire_equivalent(left, right);
            }
        }
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len());
            for (key, left) in a {
                assert_wire_equivalent(left, &b[key]);
            }
        }
        _ => assert_eq!(actual, expected),
    }
}

#[test]
fn shared_roundtrips_keep_every_f64_bit_and_optional_field() {
    for sample in fixture().samples.into_values() {
        let encoded = round_trip(&sample.kind, &sample.value.to_string()).unwrap();
        let decoded: Value = serde_json::from_str(&encoded).unwrap();
        assert_wire_equivalent(&decoded, &sample.value);
    }
}

#[test]
fn shared_rejections_and_alternate_number_spellings() {
    let fixture = fixture();
    for case in fixture.cases {
        let sample = &fixture.samples[&case.base];
        let text = match case.raw {
            Some(text) => text,
            None => {
                let mut edited = sample.value.clone();
                let (parent, leaf) = case.path.as_deref().unwrap().rsplit_once('/').unwrap();
                let target = edited.pointer_mut(parent).unwrap();
                if case.remove == Some(true) {
                    target.as_object_mut().unwrap().remove(leaf);
                } else {
                    let new_value = case.value.unwrap_or(Value::Null);
                    match target {
                        Value::Array(items) => items[leaf.parse::<usize>().unwrap()] = new_value,
                        Value::Object(fields) => {
                            fields.insert(leaf.into(), new_value);
                        }
                        _ => panic!("invalid fixture mutation"),
                    }
                }
                edited.to_string()
            }
        };
        let result = round_trip(&sample.kind, &text);
        assert_eq!(
            result.err().map(|fault| fault.code),
            case.error,
            "{}",
            case.name
        );
    }
}

#[test]
fn shared_unit_conversions_use_common_reference_values() {
    let tolerance = Tolerance::new(2e-12, 1e-12).unwrap();
    for case in fixture().normalized_units {
        let result = Unit::lookup(&case.from)
            .unwrap()
            .convert(case.value, Unit::lookup(&case.to).unwrap());
        if let Some(expected) = case.expected {
            assert!(
                tolerance.matches(result.unwrap(), expected).unwrap(),
                "{} → {}",
                case.from,
                case.to
            );
        } else {
            let actual = match result.unwrap_err() {
                MathError::IncompatibleUnits | MathError::UnknownUnit => ErrorCode::InvalidUnit,
                MathError::OutOfRange => ErrorCode::OutOfRange,
                _ => ErrorCode::NumericError,
            };
            assert_eq!(Some(actual), case.error);
        }
    }
}

#[test]
fn shared_sequence_rejections_do_not_consume_the_sequence() {
    for case in fixture().sequences {
        let direction = match case.direction.as_str() {
            "request" => Direction::Request,
            "response" => Direction::Response,
            _ => panic!("unknown fixture direction"),
        };
        let mut tracker = MessageSequence::new("run-a", direction).unwrap();
        for step in case.steps {
            let message = WorkerMessage::from_json(&step.value.to_string()).unwrap();
            assert_eq!(
                tracker.accept(&message).err().map(|fault| fault.code),
                step.error
            );
        }
    }
}

#[test]
fn frame_transform_checks_identity_epoch_and_time_before_geometry() {
    let f = fixture();
    let frame = FrameTransform::from_json(&f.samples["transform"].value.to_string()).unwrap();
    let mut time = SimulationTime::from_json(&f.samples["time"].value.to_string()).unwrap();
    let map = frame.at("lab-a", "lab-b", &time).unwrap();
    let point = Vector3::new([3.0, 4.0, 5.0]).unwrap();
    let transformed = map.point(point).unwrap();
    let tolerance = Tolerance::new(1e-12, 1e-12).unwrap();
    assert!(transformed.approx_eq(Vector3::new([6.0, 1.0, 5.0]).unwrap(), tolerance));
    assert!(
        map.inverse()
            .unwrap()
            .point(transformed)
            .unwrap()
            .approx_eq(point, tolerance)
    );
    assert_eq!(
        frame.at("lab-b", "lab-a", &time).unwrap_err().code,
        ErrorCode::InvalidFrame
    );
    time.epoch_id = "other-epoch".into();
    assert_eq!(
        frame.at("lab-a", "lab-b", &time).unwrap_err().code,
        ErrorCode::TimeMismatch
    );
    time.epoch_id = frame.epoch_id.clone();
    time.seconds = 120.0;
    time.valid_seconds.max = 121.0;
    assert_eq!(
        frame.at("lab-a", "lab-b", &time).unwrap_err().code,
        ErrorCode::OutOfRange
    );
}

#[test]
fn raw_values_pass_neither_non_finite_serialization_nor_unregistered_units() {
    let f = fixture();
    let mut state = ScienceState::from_json(&f.samples["state"].value.to_string()).unwrap();
    state.position[0] = f64::NAN;
    assert_eq!(state.to_json().unwrap_err().code, ErrorCode::InvalidPayload);
    let mut time = state.time;
    time.seconds = f64::INFINITY;
    assert_eq!(time.to_json().unwrap_err().code, ErrorCode::InvalidPayload);
    let field = InputField::from_json(&f.samples["field"].value.to_string()).unwrap();
    assert_eq!(field.value_in_si(100.0, "cm"), Ok(1.0));
    assert_eq!(
        field.value_in_si(200.0, "cm").unwrap_err().code,
        ErrorCode::OutOfRange
    );
    assert_eq!(
        field.value_in_si(1500.0, "mm").unwrap_err().code,
        ErrorCode::InvalidUnit
    );
    assert_eq!(
        field.value_in_si(f64::NAN, "m").unwrap_err().code,
        ErrorCode::InvalidPayload
    );
    assert_eq!(
        PlaybackTime {
            playback_seconds: -1.0
        }
        .validate()
        .unwrap_err()
        .code,
        ErrorCode::OutOfRange
    );
}

#[test]
fn oversized_json_is_rejected_at_the_boundary() {
    let text = " ".repeat(TEXT_BYTES + 1);
    assert_eq!(
        WorkerMessage::from_json(&text).unwrap_err().code,
        ErrorCode::LimitExceeded
    );
}
