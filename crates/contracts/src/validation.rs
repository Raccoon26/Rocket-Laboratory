use std::collections::HashSet;

use rocket_math::{Bounds, MathError, Quaternion, RigidTransform, Tolerance, Vector3, units::Unit};

use crate::*;

pub(crate) fn version(value: f64, field: &str) -> ContractResult<()> {
    if !value.is_finite() {
        return Err(Fault::new(ErrorCode::InvalidPayload, "$"));
    }
    check(value == VERSION, ErrorCode::UnsupportedVersion, field)
}

fn check(condition: bool, code: ErrorCode, field: &str) -> ContractResult<()> {
    if condition {
        Ok(())
    } else {
        Err(Fault::new(code, field))
    }
}

fn identifier(value: &str, field: &str) -> ContractResult<()> {
    let mut bytes = value.bytes();
    let valid = value.len() <= ID_LENGTH
        && bytes.next().is_some_and(|x| x.is_ascii_alphanumeric())
        && bytes.all(|x| x.is_ascii_alphanumeric() || b"._:-".contains(&x));
    check(valid, ErrorCode::InvalidId, field)
}

fn finite(values: &[f64]) -> ContractResult<()> {
    check(
        values.iter().all(|x| x.is_finite()),
        ErrorCode::InvalidPayload,
        "$",
    )
}

fn rotation(values: &[f64; 4]) -> ContractResult<()> {
    finite(values)?;
    let norm_squared: f64 = values.iter().map(|x| x * x).sum();
    check(
        (norm_squared - 1.0).abs() <= ROTATION_NORM_SQUARED_ERROR,
        ErrorCode::InvalidRotation,
        "orientation",
    )
}

fn bounds(interval: &Interval, field: &str) -> ContractResult<Bounds> {
    finite(&[interval.min, interval.max])?;
    Bounds::new(
        interval.min,
        interval.max,
        interval.min_inclusive,
        interval.max_inclusive,
    )
    .map_err(|_| Fault::new(ErrorCode::InvalidRange, field))
}

fn inside(bounds: Bounds, value: f64, field: &str) -> ContractResult<()> {
    finite(&[value])?;
    check(
        bounds.contains(value).unwrap_or(false),
        ErrorCode::OutOfRange,
        field,
    )
}

impl Fault {
    pub fn validate(&self) -> ContractResult<()> {
        if let Some(field) = &self.field {
            check(
                !field.is_empty()
                    && field.len() <= ID_LENGTH
                    && field.bytes().all(|x| (32..=126).contains(&x)),
                ErrorCode::InvalidId,
                "fault.field",
            )?;
        }
        Ok(())
    }
}

impl SimulationTime {
    pub fn validate(&self) -> ContractResult<()> {
        version(self.version, "time.version")?;
        identifier(&self.epoch_id, "time.epochId")?;
        inside(
            bounds(&self.valid_seconds, "time.validSeconds")?,
            self.seconds,
            "time.seconds",
        )
    }
}

impl PlaybackTime {
    pub fn validate(&self) -> ContractResult<()> {
        finite(&[self.playback_seconds])?;
        check(
            self.playback_seconds >= 0.0,
            ErrorCode::OutOfRange,
            "playbackSeconds",
        )
    }
}

impl FrameDefinition {
    pub fn validate(&self) -> ContractResult<()> {
        version(self.version, "frame.version")?;
        identifier(&self.frame_id, "frameId")?;
        identifier(&self.origin_id, "originId")?;
        if let Some(reference) = &self.reference_frame_id {
            identifier(reference, "referenceFrameId")?;
            check(
                reference != &self.frame_id,
                ErrorCode::InvalidFrame,
                "referenceFrameId",
            )?;
        }
        check(
            self.position_unit == "m",
            ErrorCode::InvalidUnit,
            "positionUnit",
        )?;
        let [(a, sa), (b, sb), (c, sc)] = self.axes.each_ref().map(axis);
        let odd = (u8::from(a > b) + u8::from(a > c) + u8::from(b > c)) % 2 != 0;
        let right = a != b && a != c && b != c && (sa * sb * sc < 0) == odd;
        check(
            self.handedness == "right" && right,
            ErrorCode::InvalidFrame,
            "axes",
        )
    }
}

fn axis(axis: &Axis) -> (u8, i8) {
    match axis {
        Axis::X => (0, 1),
        Axis::NegativeX => (0, -1),
        Axis::Y => (1, 1),
        Axis::NegativeY => (1, -1),
        Axis::Z => (2, 1),
        Axis::NegativeZ => (2, -1),
    }
}

impl FrameTransform {
    pub fn validate(&self) -> ContractResult<()> {
        version(self.version, "transform.version")?;
        identifier(&self.source_frame_id, "sourceFrameId")?;
        identifier(&self.target_frame_id, "targetFrameId")?;
        identifier(&self.epoch_id, "epochId")?;
        check(
            self.source_frame_id != self.target_frame_id,
            ErrorCode::InvalidFrame,
            "targetFrameId",
        )?;
        bounds(&self.valid_seconds, "validSeconds")?;
        finite(&self.translation_m)?;
        rotation(&self.orientation)
    }

    /// Returns the rigid mapping valid at the supplied epoch and instant.
    pub fn at(
        &self,
        source: &str,
        target: &str,
        time: &SimulationTime,
    ) -> ContractResult<RigidTransform> {
        self.validate()?;
        time.validate()?;
        check(
            source == self.source_frame_id && target == self.target_frame_id,
            ErrorCode::InvalidFrame,
            "frameId",
        )?;
        check(
            time.epoch_id == self.epoch_id && time.scale == self.scale,
            ErrorCode::TimeMismatch,
            "time",
        )?;
        inside(
            bounds(&self.valid_seconds, "validSeconds")?,
            time.seconds,
            "time.seconds",
        )?;
        let map_error = |_: MathError| Fault::new(ErrorCode::NumericError, "transform");
        let tolerance = Tolerance::new(ROTATION_NORM_SQUARED_ERROR, 0.0).map_err(map_error)?;
        Ok(RigidTransform {
            rotation: Quaternion::from_unit_components(self.orientation, tolerance)
                .map_err(map_error)?,
            translation: Vector3::new(self.translation_m).map_err(map_error)?,
        })
    }
}

impl ScienceState {
    pub fn validate(&self) -> ContractResult<()> {
        version(self.version, "state.version")?;
        identifier(&self.state_id, "stateId")?;
        if let Some(body_id) = &self.body_id {
            identifier(body_id, "bodyId")?;
        }
        identifier(&self.run_id, "runId")?;
        identifier(&self.frame_id, "frameId")?;
        self.time.validate()?;
        finite(&self.position)?;
        finite(&self.velocity)?;
        let attitude = self.rotation.as_ref();
        let angle_ok = optional_unit(self.units.angle.as_deref(), "rad", attitude.is_some());
        let angular_velocity_ok = optional_unit(
            self.units.angular_velocity.as_deref(),
            "rad/s",
            attitude.is_some_and(|value| value.angular_velocity.is_some()),
        );
        check(
            self.units.position == "m"
                && self.units.velocity == "m/s"
                && angle_ok
                && angular_velocity_ok,
            ErrorCode::InvalidUnit,
            "units",
        )?;
        if let Some(rotation_state) = attitude {
            rotation(&rotation_state.orientation)?;
            if let Some(angular_velocity) = &rotation_state.angular_velocity {
                finite(angular_velocity)?;
            }
        }
        if let Some(extensions) = &self.extensions {
            check(
                extensions.len() <= EXTENSIONS,
                ErrorCode::LimitExceeded,
                "extensions",
            )?;
            let mut model_ids = HashSet::new();
            for model in extensions {
                identifier(&model.model_id, "extensions.modelId")?;
                check(
                    model_ids.insert(&model.model_id),
                    ErrorCode::Duplicate,
                    "extensions.modelId",
                )?;
                check(
                    model.entries.len() <= ENTRIES,
                    ErrorCode::LimitExceeded,
                    "extensions.entries",
                )?;
                let mut keys = HashSet::new();
                for entry in &model.entries {
                    identifier(&entry.key, "extensions.key")?;
                    check(
                        keys.insert(&entry.key),
                        ErrorCode::Duplicate,
                        "extensions.key",
                    )?;
                    match &entry.value {
                        ExtensionValue::Number(number) => finite(&[*number])?,
                        ExtensionValue::Text(text) => check(
                            text.len() <= EXTENSION_STRING,
                            ErrorCode::LimitExceeded,
                            "extensions.value",
                        )?,
                        ExtensionValue::Boolean(_) => {}
                    }
                }
            }
        }
        if let Some(diagnostic) = &self.diagnostic {
            diagnostic.validate()?;
        }
        Ok(())
    }
}

fn optional_unit(value: Option<&str>, expected: &str, required: bool) -> bool {
    match value {
        Some(unit) => unit == expected,
        None => !required,
    }
}

impl InputField {
    pub fn validate(&self) -> ContractResult<()> {
        version(self.version, "field.version")?;
        identifier(&self.field_id, "fieldId")?;
        identifier(&self.label_key, "labelKey")?;
        identifier(&self.model_id, "modelId")?;
        let si =
            Unit::lookup(&self.unit).map_err(|_| Fault::new(ErrorCode::InvalidUnit, "unit"))?;
        finite(&self.dimension)?;
        check(
            si.is_canonical() && self.dimension == si.dimension().exponents().map(f64::from),
            ErrorCode::InvalidUnit,
            "dimension",
        )?;
        check(
            self.display_units.len() <= ARRAY_ITEMS
                && self.error_codes.len() <= ARRAY_ITEMS
                && self.warning_codes.len() <= ARRAY_ITEMS,
            ErrorCode::LimitExceeded,
            "field",
        )?;
        let mut display = HashSet::new();
        for unit in &self.display_units {
            let display_unit = Unit::lookup(unit)
                .map_err(|_| Fault::new(ErrorCode::InvalidUnit, "displayUnits"))?;
            check(
                si.compatible(display_unit),
                ErrorCode::InvalidUnit,
                "displayUnits",
            )?;
            check(display.insert(unit), ErrorCode::Duplicate, "displayUnits")?;
        }
        let valid = bounds(&self.range, "range")?;
        for bound in [self.range.min, self.range.max] {
            si.convert(bound, si)
                .map_err(|_| Fault::new(ErrorCode::OutOfRange, "range"))?;
        }
        inside(valid, self.default_value, "defaultValue")
    }

    /// Converts a display-unit value to the canonical SI unit and checks the declared range.
    pub fn value_in_si(&self, value: f64, symbol: &str) -> ContractResult<f64> {
        self.validate()?;
        finite(&[value])?;
        check(
            symbol == self.unit || self.display_units.iter().any(|unit| unit == symbol),
            ErrorCode::InvalidUnit,
            "unit",
        )?;
        let unit_error = |_| Fault::new(ErrorCode::InvalidUnit, "unit");
        let from = Unit::lookup(symbol).map_err(unit_error)?;
        let into = Unit::lookup(&self.unit).map_err(unit_error)?;
        let si = from.convert(value, into).map_err(|error| {
            Fault::new(
                if error == MathError::OutOfRange {
                    ErrorCode::OutOfRange
                } else {
                    ErrorCode::NumericError
                },
                "value",
            )
        })?;
        inside(bounds(&self.range, "range")?, si, "value")?;
        Ok(si)
    }
}

impl WorkerMessage {
    pub fn validate(&self) -> ContractResult<()> {
        version(self.protocol_version, "protocolVersion")?;
        identifier(&self.run_id, "runId")?;
        identifier(&self.command_id, "commandId")?;
        match &self.body {
            MessageBody::Snapshot { state } => {
                state.validate()?;
                check(
                    state.run_id == self.run_id,
                    ErrorCode::RunMismatch,
                    "body.state.runId",
                )
            }
            MessageBody::Initialized { capabilities } => {
                let versions = &capabilities.snapshot_versions;
                check(
                    versions.len() <= ARRAY_ITEMS,
                    ErrorCode::LimitExceeded,
                    "snapshotVersions",
                )?;
                let mut seen = HashSet::new();
                for value in versions {
                    check(
                        value.get() > 0,
                        ErrorCode::UnsupportedVersion,
                        "snapshotVersions",
                    )?;
                    check(
                        seen.insert(value.get()),
                        ErrorCode::Duplicate,
                        "snapshotVersions",
                    )?;
                }
                Ok(())
            }
            MessageBody::Error { fault } => fault.validate(),
            MessageBody::Init {} | MessageBody::Shutdown {} | MessageBody::Terminated {} => Ok(()),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Direction {
    Request,
    Response,
}

/// One guard per run and direction. Invalid messages leave the guard unchanged.
pub struct MessageSequence {
    run_id: String,
    direction: Direction,
    last: Option<WireUint>,
    command_ids: HashSet<String>,
}

impl MessageSequence {
    pub fn new(run_id: &str, direction: Direction) -> ContractResult<Self> {
        identifier(run_id, "runId")?;
        Ok(Self {
            run_id: run_id.into(),
            direction,
            last: None,
            command_ids: HashSet::new(),
        })
    }

    pub fn accept(&mut self, message: &WorkerMessage) -> ContractResult<()> {
        message.validate()?;
        check(
            message.run_id == self.run_id,
            ErrorCode::RunMismatch,
            "runId",
        )?;
        let request = matches!(
            message.body,
            MessageBody::Init {} | MessageBody::Shutdown {}
        );
        check(
            request == (self.direction == Direction::Request),
            ErrorCode::InvalidPayload,
            "body.kind",
        )?;
        if let Some(last) = self.last {
            check(message.seq != last, ErrorCode::Duplicate, "seq")?;
            check(
                message.seq.get() > last.get(),
                ErrorCode::InvalidSequence,
                "seq",
            )?;
        }
        if request {
            check(
                !self.command_ids.contains(&message.command_id),
                ErrorCode::Duplicate,
                "commandId",
            )?;
            check(
                self.command_ids.len() < TRACKED_COMMANDS,
                ErrorCode::LimitExceeded,
                "commandId",
            )?;
            self.command_ids.insert(message.command_id.clone());
        }
        self.last = Some(message.seq);
        Ok(())
    }
}
