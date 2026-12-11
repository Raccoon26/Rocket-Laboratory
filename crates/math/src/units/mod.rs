//! SI quantities. Affine temperatures and dimensionless angle kinds are distinguished.
mod catalog;

use crate::{
    MathError, MathResult, checked_div,
    scalar::{finite, result},
};
pub use catalog::{UNIT_CATALOG, UnitKind};

/// Exponents ordered as length, mass, time, electric current, temperature, amount, luminous intensity.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Dimension([i8; 7]);

impl Dimension {
    pub const fn new(exponents: [i8; 7]) -> Self {
        Self(exponents)
    }

    pub const fn exponents(self) -> [i8; 7] {
        self.0
    }

    pub fn product(self, other: Self) -> MathResult<Self> {
        self.combine(other, i8::checked_add)
    }

    pub fn quotient(self, other: Self) -> MathResult<Self> {
        self.combine(other, i8::checked_sub)
    }

    fn combine(self, other: Self, op: fn(i8, i8) -> Option<i8>) -> MathResult<Self> {
        let mut exponents = self.0;
        for (a, b) in exponents.iter_mut().zip(other.0) {
            *a = op(*a, b).ok_or(MathError::DimensionOverflow)?;
        }
        Ok(Self(exponents))
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Unit {
    symbol: &'static str,
    dimension: Dimension,
    kind: UnitKind,
    scale: f64,
    shift: f64,
    canonical: bool,
}

impl Unit {
    pub fn lookup(symbol: &str) -> MathResult<Self> {
        UNIT_CATALOG
            .iter()
            .copied()
            .find(|unit| unit.symbol == symbol)
            .ok_or(MathError::UnknownUnit)
    }

    pub const fn symbol(self) -> &'static str {
        self.symbol
    }
    pub const fn dimension(self) -> Dimension {
        self.dimension
    }
    pub const fn kind(self) -> UnitKind {
        self.kind
    }

    pub fn is_canonical(self) -> bool {
        self.canonical
    }

    pub fn compatible(self, other: Self) -> bool {
        self.dimension == other.dimension && self.kind == other.kind
    }

    pub fn convert(self, value: f64, target: Self) -> MathResult<f64> {
        let quantity = Quantity::from_unit(value, self)?;
        if self == target {
            Ok(value)
        } else {
            quantity.in_unit(target)
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Quantity {
    si: f64,
    dimension: Dimension,
    kind: UnitKind,
}

impl Quantity {
    pub fn from_unit(value: f64, unit: Unit) -> MathResult<Self> {
        let shifted = result(finite(value)? + unit.shift)?;
        Self::new(multiply(shifted, unit.scale)?, unit.dimension, unit.kind)
    }

    fn new(si: f64, dimension: Dimension, kind: UnitKind) -> MathResult<Self> {
        result(si)?;
        if kind == UnitKind::AbsoluteTemperature && si < 0.0 {
            return Err(MathError::OutOfRange);
        }
        Ok(Self {
            si,
            dimension,
            kind,
        })
    }

    pub const fn si(self) -> f64 {
        self.si
    }
    pub const fn dimension(self) -> Dimension {
        self.dimension
    }
    pub const fn kind(self) -> UnitKind {
        self.kind
    }

    pub fn in_unit(self, target: Unit) -> MathResult<f64> {
        if self.dimension != target.dimension || self.kind != target.kind {
            return Err(MathError::IncompatibleUnits);
        }
        result(checked_div(self.si, target.scale)? - target.shift)
    }

    pub fn checked_add(self, other: Self) -> MathResult<Self> {
        self.additive(other, false)
    }

    pub fn checked_sub(self, other: Self) -> MathResult<Self> {
        self.additive(other, true)
    }

    fn additive(self, other: Self, subtract: bool) -> MathResult<Self> {
        use UnitKind::{AbsoluteTemperature, TemperatureInterval};
        if self.dimension != other.dimension {
            return Err(MathError::IncompatibleUnits);
        }
        let kind = match (self.kind, other.kind, subtract) {
            (AbsoluteTemperature, AbsoluteTemperature, true) => TemperatureInterval,
            (AbsoluteTemperature, AbsoluteTemperature, false) => {
                return Err(MathError::IncompatibleUnits);
            }
            (AbsoluteTemperature, TemperatureInterval, _)
            | (TemperatureInterval, AbsoluteTemperature, false) => AbsoluteTemperature,
            (a, b, _) if a == b => a,
            _ => return Err(MathError::IncompatibleUnits),
        };
        Self::new(
            if subtract {
                self.si - other.si
            } else {
                self.si + other.si
            },
            self.dimension,
            kind,
        )
    }

    pub fn product(self, other: Self) -> MathResult<Self> {
        self.combination(other, false)
    }

    pub fn quotient(self, other: Self) -> MathResult<Self> {
        self.combination(other, true)
    }

    fn combination(self, other: Self, divide: bool) -> MathResult<Self> {
        if self.kind != UnitKind::Linear || other.kind != UnitKind::Linear {
            return Err(MathError::IncompatibleUnits);
        }
        if divide {
            Self::new(
                checked_div(self.si, other.si)?,
                self.dimension.quotient(other.dimension)?,
                UnitKind::Linear,
            )
        } else {
            Self::new(
                multiply(self.si, other.si)?,
                self.dimension.product(other.dimension)?,
                UnitKind::Linear,
            )
        }
    }
}

fn multiply(a: f64, b: f64) -> MathResult<f64> {
    let product = result(a * b)?;
    if a != 0.0 && b != 0.0 && product == 0.0 {
        return Err(MathError::Underflow);
    }
    Ok(product)
}
