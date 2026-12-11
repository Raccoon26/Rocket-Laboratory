use rocket_contracts::{ErrorCode, Fault};
use rocket_math::Vector;

use crate::State;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ObservedOrder {
    Estimated(f64),
    /// Zero error at either level leaves a logarithmic rate undetermined.
    Unresolved,
}

pub fn observed_order(
    coarse_h: f64,
    fine_h: f64,
    coarse_error: f64,
    fine_error: f64,
) -> Result<ObservedOrder, Fault> {
    if ![coarse_h, fine_h, coarse_error, fine_error]
        .iter()
        .all(|x| x.is_finite())
        || fine_h <= 0.0
        || coarse_h <= fine_h
        || coarse_error < 0.0
        || fine_error < 0.0
    {
        return Err(Fault::new(ErrorCode::InvalidRange, "convergence"));
    }
    if coarse_error == 0.0 || fine_error == 0.0 {
        return Ok(ObservedOrder::Unresolved);
    }
    fn log_ratio(left: f64, right: f64) -> f64 {
        let ratio = left / right;
        if ratio.is_finite() && ratio.is_normal() {
            ratio.ln()
        } else {
            left.ln() - right.ln()
        }
    }
    let order = log_ratio(coarse_error, fine_error) / log_ratio(coarse_h, fine_h);
    if !order.is_finite() {
        return Err(Fault::new(ErrorCode::NumericError, "convergence.order"));
    }
    Ok(ObservedOrder::Estimated(order))
}

/// Maximum of absolute component errors divided by caller-provided reference scales.
pub fn scaled_reference_error<const N: usize>(
    state: &State<N>,
    expected: &State<N>,
    scales: &State<N>,
) -> Result<f64, Fault> {
    if N == 0 || !scales.iter().all(|x| x.is_finite() && *x > 0.0) {
        return Err(Fault::new(ErrorCode::InvalidRange, "reference.scales"));
    }
    let finite = |value| {
        Vector::new(value).map_err(|_| Fault::new(ErrorCode::InvalidPayload, "reference.state"))
    };
    finite(*state)?;
    finite(*expected)?;
    let mut norm = 0.0_f64;
    for ((a, b), scale) in state.iter().zip(expected).zip(scales) {
        let difference = a - b;
        let ratio = if difference.is_finite() {
            difference.abs() / scale
        } else {
            (a / scale - b / scale).abs()
        };
        if !ratio.is_finite() {
            return Err(Fault::new(ErrorCode::NumericError, "reference.error"));
        }
        norm = norm.max(ratio);
    }
    Ok(norm)
}
