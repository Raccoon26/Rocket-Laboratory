//! CPU f64 numerical primitives and SI quantities.

mod linear;
mod rotation;
mod scalar;
pub mod units;

pub use linear::{Matrix, Matrix2, Matrix3, Vector, Vector2, Vector3};
pub use rotation::{Quaternion, RigidTransform};
pub use scalar::{
    Bounds, MathError, MathResult, Statistics, Tolerance, checked_div, interpolate, statistics,
};
