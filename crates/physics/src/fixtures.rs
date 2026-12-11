use rocket_contracts::{
    Axis, ContractResult, FrameDefinition, Interval, SimulationTime, TimeScale, VERSION, WireUint,
};
use rocket_math::units::{Quantity, Unit};

use crate::equations::G;
use crate::{Cartesian, MAX_SECONDS, Measured, Model};

pub(crate) const LAB_MASS: f64 = 2.0;
pub(crate) const LAB_FORCE: f64 = 6.0;
pub(crate) const LAB_DAMPING: f64 = 1.0;
pub(crate) const LAB_SPIN: f64 = 1.0;
pub(crate) const GRAVITY_MASS: f64 = 0.5 / G;
pub(crate) const GRAVITY_FLOOR: f64 = 0.25;
pub(crate) const ORBIT_FLOOR: f64 = 0.2;
pub(crate) const LAB_SEPARATION: f64 = 1.0;
pub(crate) const ELLIPTIC_PERIAPSIS: f64 = 0.6;

/// Immutable educational inputs available to the browser Worker.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u32)]
pub enum Fixture {
    ConstantForce = 3,
    LinearDamping = 4,
    FreeRotor = 5,
    GravityPair = 6,
    CircularOrbit = 7,
    EllipticOrbit = 8,
}

impl Fixture {
    pub const fn from_abi(id: u32) -> Option<Self> {
        match id {
            3 => Some(Self::ConstantForce),
            4 => Some(Self::LinearDamping),
            5 => Some(Self::FreeRotor),
            6 => Some(Self::GravityPair),
            7 => Some(Self::CircularOrbit),
            8 => Some(Self::EllipticOrbit),
            _ => None,
        }
    }

    pub fn model(self) -> ContractResult<Model> {
        self.configured_model(&[])
    }

    pub(crate) fn configured_model(self, inputs: &[f64]) -> ContractResult<Model> {
        let value = |i, default| inputs.get(i).copied().unwrap_or(default);
        let frame = education_frame();
        let cart = |position_m, velocity_m_per_s| Cartesian {
            position_m,
            velocity_m_per_s,
        };
        match self {
            Self::ConstantForce => Model::particle(
                &frame,
                cart([1.0, 2.0, 3.0], [1.0, 0.5, -0.25]),
                Measured::new(value(0, LAB_MASS), "kg"),
                [value(1, LAB_FORCE), -2.0, 0.0].map(|f| Measured::new(f, "N")),
                None,
            ),
            Self::LinearDamping => Model::particle(
                &frame,
                cart([0.0; 3], [2.0, 0.0, 0.0]),
                Measured::new(value(0, LAB_MASS), "kg"),
                [Measured::new(0.0, "N"); 3],
                Some(Measured::new(value(1, LAB_DAMPING), "s")),
            ),
            Self::FreeRotor => {
                let kg = Quantity::from_unit(1.0, Unit::lookup("kg").unwrap()).unwrap();
                let square_metre = Unit::lookup("m^2").unwrap();
                let inertia = [2.0, 2.0, 4.0].map(|i| {
                    kg.product(Quantity::from_unit(i, square_metre).unwrap())
                        .unwrap()
                });
                Model::free_rotor(
                    &frame,
                    inertia,
                    [1.0, 0.0, 0.0, 0.0],
                    [0.0, 0.0, value(0, LAB_SPIN)],
                )
            }
            Self::GravityPair => Model::mutual_gravity(
                &frame,
                [
                    cart([-LAB_SEPARATION / 2.0, 0.0, 0.0], [0.0; 3]),
                    cart([LAB_SEPARATION / 2.0, 0.0, 0.0], [0.0; 3]),
                ],
                [Measured::new(value(0, GRAVITY_MASS), "kg"); 2],
                Measured::new(value(1, GRAVITY_FLOOR), "m"),
            ),
            Self::CircularOrbit | Self::EllipticOrbit => {
                let (distance, speed) = if self == Self::CircularOrbit {
                    (LAB_SEPARATION, 1.0)
                } else {
                    (ELLIPTIC_PERIAPSIS, (1.4_f64 / ELLIPTIC_PERIAPSIS).sqrt())
                };
                Model::bound_orbit(
                    &frame,
                    [
                        cart([-0.75 * distance, 0.0, 0.0], [0.0, -0.75 * speed, 0.0]),
                        cart([0.25 * distance, 0.0, 0.0], [0.0, 0.25 * speed, 0.0]),
                    ],
                    [Measured::new(0.25 / G, "kg"), Measured::new(0.75 / G, "kg")],
                    Measured::new(value(0, ORBIT_FLOOR), "m"),
                )
            }
        }
    }
}

pub fn education_frame() -> FrameDefinition {
    FrameDefinition {
        version: VERSION,
        frame_id: "education-inertial".into(),
        origin_id: "education-origin".into(),
        reference_frame_id: None,
        axes: [Axis::X, Axis::Y, Axis::Z],
        handedness: "right".into(),
        position_unit: "m".into(),
    }
}

pub fn education_clock() -> SimulationTime {
    SimulationTime {
        version: VERSION,
        epoch_id: "education-epoch".into(),
        scale: TimeScale::Simulation,
        seconds: 0.0,
        valid_seconds: Interval {
            min: 0.0,
            max: MAX_SECONDS,
            min_inclusive: true,
            max_inclusive: true,
        },
        output_seq: WireUint::new(0).unwrap(),
        event_seq: WireUint::new(0).unwrap(),
    }
}
