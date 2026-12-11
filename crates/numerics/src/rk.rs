use rocket_contracts::ErrorCode;

use crate::solve::{RunResult, Runtime, failure, stalled};
use crate::{ErrorEstimate, FailureKind, Method, Sample, State};

pub(crate) struct Trial<const N: usize> {
    pub state: State<N>,
    pub error: Option<ErrorEstimate<N>>,
}

pub(crate) fn attempt<const N: usize>(
    runtime: &mut Runtime<'_, N>,
    method: Method<N>,
    now: &Sample<N>,
    next: f64,
) -> RunResult<Trial<N>> {
    let t = now.seconds;
    let midpoint = midpoint(t, next)?;
    let first = runtime.rhs(t, &now.state)?;
    let coarse = rk4(runtime, t, next, &now.state, &first)?;
    let Method::AdaptiveRk4 {
        absolute, relative, ..
    } = method
    else {
        return Ok(Trial {
            state: coarse,
            error: None,
        });
    };
    let half = rk4(runtime, t, midpoint, &now.state, &first)?;
    let middle_slope = runtime.rhs(midpoint, &half)?;
    let fine = rk4(runtime, midpoint, next, &half, &middle_slope)?;
    let fraction = (midpoint - t) / (next - t);
    let weight = fraction.powi(5) + (1.0 - fraction).powi(5);
    let correction = weight / (1.0 - weight);
    let mut component_abs = [0.0; N];
    let mut ratio = 0.0_f64;
    for i in 0..N {
        let difference = fine[i] - coarse[i];
        // Scale before subtracting if an otherwise representable estimate overflows.
        let error = if difference.is_finite() {
            (difference * correction).abs()
        } else {
            (fine[i] * correction - coarse[i] * correction).abs()
        };
        let magnitude = now.state[i].abs().max(fine[i].abs());
        let scaled = if relative != 0.0 && magnitude > 1.0 {
            (error / magnitude) / (absolute[i] / magnitude + relative)
        } else {
            error / (absolute[i] + relative * magnitude)
        };
        if !error.is_finite() || !scaled.is_finite() {
            return Err(failure(
                FailureKind::ArithmeticOverflow,
                ErrorCode::NumericError,
                "error.estimate",
            ));
        }
        component_abs[i] = error;
        ratio = ratio.max(scaled);
    }
    Ok(Trial {
        state: fine,
        error: Some(ErrorEstimate {
            component_abs,
            max_scaled: ratio,
        }),
    })
}

fn midpoint(start: f64, end: f64) -> RunResult<f64> {
    let middle = start + (end - start) * 0.5;
    if start < middle && middle < end {
        Ok(middle)
    } else {
        Err(stalled())
    }
}

fn rk4<const N: usize>(
    runtime: &mut Runtime<'_, N>,
    t: f64,
    next: f64,
    y: &State<N>,
    k1: &State<N>,
) -> RunResult<State<N>> {
    let h = next - t;
    let mid = midpoint(t, next)?;
    let half = h * 0.5;
    let v2 = increment(runtime, y, k1, half)?;
    let k2 = runtime.rhs(mid, &v2)?;
    let v3 = increment(runtime, y, &k2, half)?;
    let k3 = runtime.rhs(mid, &v3)?;
    let v4 = increment(runtime, y, &k3, h)?;
    let k4 = runtime.rhs(next, &v4)?;
    runtime.state(std::array::from_fn(|i| {
        // The RK4 weights sum to one. Preserve identical stage derivatives without
        // reintroducing rounding from the individual divisions by three and six.
        let weighted = if k1[i] == k2[i] && k1[i] == k3[i] && k1[i] == k4[i] {
            k1[i]
        } else {
            k1[i] / 6.0 + k2[i] / 3.0 + k3[i] / 3.0 + k4[i] / 6.0
        };
        weighted.mul_add(h, y[i])
    }))
}

fn increment<const N: usize>(
    runtime: &Runtime<'_, N>,
    state: &State<N>,
    derivative: &State<N>,
    step: f64,
) -> RunResult<State<N>> {
    runtime.state(std::array::from_fn(|i| {
        derivative[i].mul_add(step, state[i])
    }))
}
