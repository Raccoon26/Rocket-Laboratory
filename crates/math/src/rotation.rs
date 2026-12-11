use crate::scalar::finite;
use crate::{MathError, MathResult, Matrix3, Tolerance, Vector, Vector3};

/// Active, right-handed rotation, stored in scalar-first [w, x, y, z] order.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Quaternion([f64; 4]);

impl Quaternion {
    pub const IDENTITY: Self = Self([1.0, 0.0, 0.0, 0.0]);

    pub fn from_axis_angle(axis: Vector3, radians: f64) -> MathResult<Self> {
        let (sin, cos) = (finite(radians)? / 2.0).sin_cos();
        let [x, y, z] = axis.normalized()?.components();
        Self::normalized([cos, x * sin, y * sin, z * sin])
    }

    pub fn normalized(components: [f64; 4]) -> MathResult<Self> {
        Ok(Self(Vector::new(components)?.normalized()?.components()))
    }

    pub fn from_unit_components(values: [f64; 4], tolerance: Tolerance) -> MathResult<Self> {
        let vector = Vector::new(values)?;
        let norm = vector.norm()?;
        if norm == 0.0 || !tolerance.matches(norm, 1.0)? {
            return Err(MathError::InvalidRotation);
        }
        Self::normalized(values)
    }

    pub const fn components(self) -> [f64; 4] {
        self.0
    }

    pub fn inverse(self) -> Self {
        let [w, x, y, z] = self.0;
        Self([w, -x, -y, -z])
    }

    /// Applies `other` first and then `self`.
    pub fn compose(self, other: Self) -> MathResult<Self> {
        let [w, x, y, z] = self.0;
        let [a, b, c, d] = other.0;
        Self::normalized([
            w * a - x * b - y * c - z * d,
            w * b + x * a + y * d - z * c,
            w * c - x * d + y * a + z * b,
            w * d + x * c - y * b + z * a,
        ])
    }

    pub fn as_matrix(self) -> MathResult<Matrix3> {
        let [w, x, y, z] = self.0;
        Matrix3::new([
            [
                1.0 - 2.0 * (y * y + z * z),
                2.0 * (x * y - w * z),
                2.0 * (x * z + w * y),
            ],
            [
                2.0 * (x * y + w * z),
                1.0 - 2.0 * (x * x + z * z),
                2.0 * (y * z - w * x),
            ],
            [
                2.0 * (x * z - w * y),
                2.0 * (y * z + w * x),
                1.0 - 2.0 * (x * x + y * y),
            ],
        ])
    }

    pub fn rotate(self, vector: Vector3) -> MathResult<Vector3> {
        self.as_matrix()?.apply(vector)
    }

    pub fn approx_eq(self, other: Self, tolerance: Tolerance) -> bool {
        let same_sign = self
            .0
            .into_iter()
            .zip(other.0)
            .all(|(x, y)| tolerance.matches_finite(x, y));
        same_sign
            || self
                .0
                .into_iter()
                .zip(other.0)
                .all(|(x, y)| tolerance.matches_finite(x, -y))
    }
}

/// Points use R p + t. Direction vectors use R v in the same coordinate units.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RigidTransform {
    pub rotation: Quaternion,
    pub translation: Vector3,
}

impl RigidTransform {
    pub fn point(self, value: Vector3) -> MathResult<Vector3> {
        self.direction(value)?.checked_add(self.translation)
    }

    pub fn direction(self, value: Vector3) -> MathResult<Vector3> {
        self.rotation.rotate(value)
    }

    pub fn inverse(self) -> MathResult<Self> {
        let rotation = self.rotation.inverse();
        let translation = rotation.rotate(self.translation.scaled(-1.0)?)?;
        Ok(Self {
            rotation,
            translation,
        })
    }
}
