use std::{error::Error, fmt};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MathError {
    NonFinite,
    Overflow,
    Underflow,
    DivisionByZero,
    InvalidTolerance,
    InvalidBounds,
    OutOfRange,
    EmptySample,
    DegenerateVector,
    InvalidRotation,
    SingularMatrix,
    IncompatibleUnits,
    UnknownUnit,
    DimensionOverflow,
}

impl fmt::Display for MathError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::NonFinite => "input is not finite",
            Self::Overflow => "result exceeds the finite f64 range",
            Self::Underflow => "nonzero result rounded to zero",
            Self::DivisionByZero => "divisor is zero",
            Self::InvalidTolerance => "tolerances must be finite and nonnegative",
            Self::InvalidBounds => "bounds are empty or inverted",
            Self::OutOfRange => "value falls outside its bounds",
            Self::EmptySample => "at least one observation is required",
            Self::DegenerateVector => "zero vector has no direction",
            Self::InvalidRotation => "rotation does not have unit norm",
            Self::SingularMatrix => "matrix is singular at the supplied pivot tolerance",
            Self::IncompatibleUnits => "unit dimensions or quantity kinds differ",
            Self::UnknownUnit => "unit is not in the catalog",
            Self::DimensionOverflow => "dimension exponent overflow",
        })
    }
}

impl Error for MathError {}
pub type MathResult<T> = Result<T, MathError>;

pub(crate) fn finite(value: f64) -> MathResult<f64> {
    value
        .is_finite()
        .then_some(value)
        .ok_or(MathError::NonFinite)
}

pub(crate) fn result(value: f64) -> MathResult<f64> {
    value
        .is_finite()
        .then_some(value)
        .ok_or(MathError::Overflow)
}

pub fn checked_div(numerator: f64, denominator: f64) -> MathResult<f64> {
    finite(numerator)?;
    finite(denominator)?;
    if denominator == 0.0 {
        return Err(MathError::DivisionByZero);
    }
    let quotient = result(numerator / denominator)?;
    if numerator != 0.0 && quotient == 0.0 {
        return Err(MathError::Underflow);
    }
    Ok(quotient)
}

/// Absolute tolerance is expressed in the compared quantity's units.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Tolerance {
    absolute: f64,
    relative: f64,
}

impl Tolerance {
    pub const EXACT: Self = Self {
        absolute: 0.0,
        relative: 0.0,
    };

    pub fn new(absolute: f64, relative: f64) -> MathResult<Self> {
        if !absolute.is_finite() || !relative.is_finite() || absolute < 0.0 || relative < 0.0 {
            return Err(MathError::InvalidTolerance);
        }
        Ok(Self { absolute, relative })
    }

    pub fn matches(self, a: f64, b: f64) -> MathResult<bool> {
        finite(a)?;
        finite(b)?;
        Ok(self.matches_finite(a, b))
    }

    pub(crate) fn near_zero_at_unit_scale(self, value: f64) -> bool {
        value.abs() <= self.absolute.max(self.relative)
    }

    pub(crate) fn matches_finite(self, a: f64, b: f64) -> bool {
        let difference = (a - b).abs();
        if difference <= self.absolute {
            return true;
        }
        let scale = a.abs().max(b.abs());
        if difference.is_finite() {
            difference / scale <= self.relative
        } else {
            (a / scale - b / scale).abs() <= self.relative
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Bounds {
    min: f64,
    max: f64,
    min_inclusive: bool,
    max_inclusive: bool,
}

impl Bounds {
    pub fn new(min: f64, max: f64, min_inclusive: bool, max_inclusive: bool) -> MathResult<Self> {
        finite(min)?;
        finite(max)?;
        if min > max || (min == max && !(min_inclusive && max_inclusive)) {
            return Err(MathError::InvalidBounds);
        }
        Ok(Self {
            min,
            max,
            min_inclusive,
            max_inclusive,
        })
    }

    pub fn closed(min: f64, max: f64) -> MathResult<Self> {
        Self::new(min, max, true, true)
    }

    pub fn contains(self, value: f64) -> MathResult<bool> {
        finite(value)?;
        let lower = value > self.min || (self.min_inclusive && value == self.min);
        let upper = value < self.max || (self.max_inclusive && value == self.max);
        Ok(lower && upper)
    }

    pub fn require(self, value: f64) -> MathResult<f64> {
        self.contains(value)?
            .then_some(value)
            .ok_or(MathError::OutOfRange)
    }
}

/// Linear interpolation on [0, 1], with exact endpoints.
pub fn interpolate(left: f64, right: f64, fraction: f64) -> MathResult<f64> {
    finite(left)?;
    finite(right)?;
    Bounds::closed(0.0, 1.0)?.require(fraction)?;
    if fraction == 0.0 || left == right {
        return Ok(left);
    }
    if fraction == 1.0 {
        return Ok(right);
    }
    if left.is_sign_positive() == right.is_sign_positive() {
        result(fraction.mul_add(right - left, left))
    } else {
        result(fraction.mul_add(right, (1.0 - fraction) * left))
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Statistics {
    pub count: usize,
    pub min: f64,
    pub max: f64,
    pub mean: f64,
    pub population_variance: f64,
}

pub fn statistics(values: &[f64]) -> MathResult<Statistics> {
    let (&first, rest) = values.split_first().ok_or(MathError::EmptySample)?;
    let first = finite(first)?;
    let (mut min, mut max) = (first, first);
    for &value in rest {
        finite(value)?;
        min = min.min(value);
        max = max.max(value);
    }

    let scale = min.abs().max(max.abs());
    let (mean, variance) = if scale == 0.0 || min == max {
        (first, 0.0)
    } else {
        let count = values.len() as f64;
        let (mut sum, mut compensation) = (0.0_f64, 0.0);
        for sample in values {
            let scaled = sample / scale;
            let next = sum + scaled;
            // Neumaier compensation preserves small contributions across cancellation.
            compensation += if sum.abs() >= scaled.abs() {
                (sum - next) + scaled
            } else {
                (scaled - next) + sum
            };
            sum = next;
        }
        let mean_scaled = (sum + compensation) / count;
        let variance_scaled = values
            .iter()
            .map(|x| (x / scale - mean_scaled).powi(2))
            .sum::<f64>()
            / count;
        let deviation = result(variance_scaled.sqrt() * scale)?;
        let variance = result(deviation * deviation)?;
        if variance == 0.0 {
            return Err(MathError::Underflow);
        }
        (result(mean_scaled * scale)?, variance)
    };
    Ok(Statistics {
        count: values.len(),
        min,
        max,
        mean,
        population_variance: variance,
    })
}
