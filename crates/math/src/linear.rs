use crate::scalar::result;
use crate::{MathError, MathResult, Tolerance, checked_div, interpolate};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Vector<const N: usize>([f64; N]);
pub type Vector2 = Vector<2>;
pub type Vector3 = Vector<3>;

impl<const N: usize> Vector<N> {
    pub fn new(values: [f64; N]) -> MathResult<Self> {
        values
            .iter()
            .all(|x| x.is_finite())
            .then_some(Self(values))
            .ok_or(MathError::NonFinite)
    }

    pub const fn zero() -> Self {
        Self([0.0; N])
    }

    pub const fn components(self) -> [f64; N] {
        self.0
    }

    pub(crate) fn calculated(values: [f64; N]) -> MathResult<Self> {
        values
            .iter()
            .all(|x| x.is_finite())
            .then_some(Self(values))
            .ok_or(MathError::Overflow)
    }

    pub fn checked_add(self, other: Self) -> MathResult<Self> {
        Self::calculated(std::array::from_fn(|i| self.0[i] + other.0[i]))
    }

    pub fn checked_sub(self, other: Self) -> MathResult<Self> {
        Self::calculated(std::array::from_fn(|i| self.0[i] - other.0[i]))
    }

    pub fn scaled(self, factor: f64) -> MathResult<Self> {
        crate::scalar::finite(factor)?;
        Self::calculated(self.0.map(|x| x * factor))
    }

    pub fn divided(self, divisor: f64) -> MathResult<Self> {
        checked_div(0.0, divisor)?;
        let mut output = self.0;
        for value in &mut output {
            *value = checked_div(*value, divisor)?;
        }
        Ok(Self(output))
    }

    pub fn dot(self, other: Self) -> MathResult<f64> {
        self.0
            .into_iter()
            .zip(other.0)
            .try_fold(0.0, |sum, (a, b)| result(a.mul_add(b, sum)))
    }

    pub fn norm(self) -> MathResult<f64> {
        result(self.0.into_iter().fold(0.0, f64::hypot))
    }

    /// Scales first so finite vectors near either end of the f64 range can be normalized.
    pub fn normalized(self) -> MathResult<Self> {
        let scale = self.0.into_iter().map(f64::abs).fold(0.0, f64::max);
        if scale == 0.0 {
            return Err(MathError::DegenerateVector);
        }
        let scaled = self.0.map(|x| x / scale);
        let norm = scaled.into_iter().fold(0.0, f64::hypot);
        Ok(Self(scaled.map(|x| x / norm)))
    }

    pub fn approx_eq(self, other: Self, tolerance: Tolerance) -> bool {
        self.0
            .into_iter()
            .zip(other.0)
            .all(|(a, b)| tolerance.matches_finite(a, b))
    }

    pub fn lerp(self, other: Self, fraction: f64) -> MathResult<Self> {
        crate::Bounds::closed(0.0, 1.0)?.require(fraction)?;
        let mut output = self.0;
        for (value, end) in output.iter_mut().zip(other.0) {
            *value = interpolate(*value, end, fraction)?;
        }
        Ok(Self(output))
    }
}

impl Vector3 {
    pub fn cross(self, other: Self) -> MathResult<Self> {
        let [x, y, z] = self.0;
        let [u, v, w] = other.0;
        Self::calculated([y * w - z * v, z * u - x * w, x * v - y * u])
    }
}

/// Row-major square matrix acting on column vectors.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Matrix<const N: usize>([Vector<N>; N]);
pub type Matrix2 = Matrix<2>;
pub type Matrix3 = Matrix<3>;

impl<const N: usize> Matrix<N> {
    pub fn new(rows: [[f64; N]; N]) -> MathResult<Self> {
        let mut output = [Vector::zero(); N];
        for (row, values) in output.iter_mut().zip(rows) {
            *row = Vector::new(values)?;
        }
        Ok(Self(output))
    }

    pub fn identity() -> Self {
        Self(std::array::from_fn(|i| {
            Vector(std::array::from_fn(|j| if i == j { 1.0 } else { 0.0 }))
        }))
    }

    pub fn rows(self) -> [[f64; N]; N] {
        self.0.map(Vector::components)
    }

    pub fn transpose(self) -> Self {
        Self(std::array::from_fn(|i| {
            Vector(std::array::from_fn(|j| self.0[j].0[i]))
        }))
    }

    pub fn apply(self, vector: Vector<N>) -> MathResult<Vector<N>> {
        let mut output = [0.0; N];
        for (value, row) in output.iter_mut().zip(self.0) {
            *value = row.dot(vector)?;
        }
        Ok(Vector(output))
    }

    pub fn multiply(self, other: Self) -> MathResult<Self> {
        let columns = other.transpose().0;
        let mut output = [Vector::zero(); N];
        for (out, row) in output.iter_mut().zip(self.0) {
            for (value, column) in out.0.iter_mut().zip(columns) {
                *value = row.dot(column)?;
            }
        }
        Ok(Self(output))
    }

    pub fn approx_eq(self, other: Self, tolerance: Tolerance) -> bool {
        self.0
            .into_iter()
            .zip(other.0)
            .all(|(a, b)| a.approx_eq(b, tolerance))
    }

    /// Gauss–Jordan with partial pivoting. Tolerance is applied to pivots
    /// after dividing the matrix by its largest absolute entry.
    pub fn inverse(self, tolerance: Tolerance) -> MathResult<Self> {
        let mut left = self.rows();
        let scale = left.iter().flatten().map(|x| x.abs()).fold(0.0, f64::max);
        if scale == 0.0 {
            return Err(MathError::SingularMatrix);
        }
        for value in left.iter_mut().flatten() {
            *value = checked_div(*value, scale)?;
        }
        let mut right = Self::identity().rows();
        for col in 0..N {
            let pivot = (col..N)
                .max_by(|&a, &b| left[a][col].abs().total_cmp(&left[b][col].abs()))
                .unwrap_or(col);
            if tolerance.near_zero_at_unit_scale(left[pivot][col]) {
                return Err(MathError::SingularMatrix);
            }
            left.swap(col, pivot);
            right.swap(col, pivot);
            let divisor = left[col][col];
            for j in 0..N {
                left[col][j] = checked_div(left[col][j], divisor)?;
                right[col][j] = checked_div(right[col][j], divisor)?;
            }
            let left_pivot = left[col];
            let right_pivot = right[col];
            for row in 0..N {
                if row == col {
                    continue;
                }
                let factor = left[row][col];
                for j in 0..N {
                    left[row][j] = result((-factor).mul_add(left_pivot[j], left[row][j]))?;
                    right[row][j] = result((-factor).mul_add(right_pivot[j], right[row][j]))?;
                }
                left[row][col] = 0.0;
            }
        }
        for value in right.iter_mut().flatten() {
            *value = checked_div(*value, scale)?;
        }
        Self::new(right)
    }
}
