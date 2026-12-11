use rocket_contracts::{ErrorCode, InputField, Interval, VERSION, Verification};
use rocket_math::units::Unit;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ModelId {
    Particle,
    Rotor,
    Gravity,
    Orbit,
}

#[derive(Debug)]
pub struct Metadata {
    pub id: &'static str,
    pub version: u32,
    pub field: &'static str,
    pub purpose: &'static str,
    pub assumptions: &'static str,
    pub domain: &'static str,
    pub state_units: &'static [&'static str],
    pub reference: &'static str,
    pub verification: Verification,
}

pub const METHODS: [&str; 2] = ["rk4-fixed", "rk4-step-doubling"];

impl ModelId {
    pub fn metadata(self) -> Metadata {
        let (id, field, purpose, assumptions, domain, state_units, reference) = match self {
            Self::Particle => (
                "education.particle",
                "PM-01",
                "Work and momentum of a point mass",
                "Inertial axes, constant mass and uniform force, optional isotropic linear damping",
                "Nonrelativistic ideal motion in fixed Cartesian axes for at most 64 s",
                &["m", "m/s", "J"][..],
                "analytic/constant-force-and-linear-damping-v1",
            ),
            Self::Rotor => (
                "education.free-rotor",
                "PM-02",
                "Torque-free rotation about the center of mass",
                "Rigid body with fixed principal moments, no external torque, center at rest",
                "Principal-frame angular velocity, active scalar-first quaternion, at most 64 s",
                &["1", "rad/s"][..],
                "analytic/principal-spin-and-free-invariants-v1",
            ),
            Self::Gravity => (
                "education.two-body-gravity",
                "PM-03",
                "Mutual attraction and energy of two masses",
                "Isolated point masses or exterior spherical fields, fixed Newtonian G",
                "Separated centers in inertial axes for at most 64 s",
                &["m", "m/s"][..],
                "analytic/mutual-gravity-force-and-invariants-v1",
            ),
            Self::Orbit => (
                "education.kepler-orbit",
                "PM-04",
                "Bound circular and elliptic two-body motion",
                "Already separated bodies, no external forces or additional bodies",
                "Negative relative energy, eccentricity <= 0.8, periapsis outside separation floor, at most 64 s",
                &["m", "m/s"][..],
                "analytic/circular-and-elliptic-kepler-v1",
            ),
        };
        Metadata {
            id,
            version: 1,
            field,
            purpose,
            assumptions,
            domain,
            state_units,
            reference,
            verification: Verification::Limited,
        }
    }

    pub fn input(self, input: Input) -> Option<InputField> {
        let (suffix, unit, display, default, min, max) = match (self, input) {
            (Self::Particle, Input::Mass) => ("mass", "kg", &["kg", "g"][..], 2.0, 1e-6, 1e6),
            (Self::Gravity | Self::Orbit, Input::Mass) => {
                ("mass", "kg", &["kg"][..], 1e10, 1.0, 1e15)
            }
            (Self::Particle, Input::Force) => ("force", "N", &["N"][..], 0.0, -1e6, 1e6),
            (Self::Particle, Input::DampingTime) => {
                ("damping-time", "s", &["s", "ms"][..], 1.0, 0.05, 64.0)
            }
            (Self::Gravity | Self::Orbit, Input::Separation) => {
                ("min-separation", "m", &["m", "cm"][..], 0.2, 0.01, 100.0)
            }
            _ => return None,
        };
        let metadata = self.metadata();
        let field_id = format!("{}.{}", metadata.id, suffix);
        Some(InputField {
            version: VERSION,
            label_key: field_id.clone(),
            field_id,
            unit: unit.into(),
            display_units: display.iter().map(|s| (*s).into()).collect(),
            dimension: Unit::lookup(unit)
                .expect("registered SI input unit")
                .dimension()
                .exponents()
                .map(f64::from),
            default_value: default,
            range: Interval {
                min,
                max,
                min_inclusive: true,
                max_inclusive: true,
            },
            error_codes: vec![
                ErrorCode::InvalidUnit,
                ErrorCode::InvalidRange,
                ErrorCode::OutOfRange,
                ErrorCode::InvalidPayload,
            ],
            warning_codes: vec![],
            model_id: metadata.id.into(),
            verification: metadata.verification,
        })
    }
}

#[derive(Debug, Clone, Copy)]
pub enum Input {
    Mass,
    Force,
    DampingTime,
    Separation,
}

#[derive(Debug, Clone, Copy)]
pub struct Measured<'a> {
    pub value: f64,
    pub unit: &'a str,
}

impl<'a> Measured<'a> {
    pub const fn new(value: f64, unit: &'a str) -> Self {
        Self { value, unit }
    }
}
