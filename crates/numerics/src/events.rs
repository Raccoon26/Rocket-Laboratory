use rocket_contracts::ErrorCode;
use rocket_math::interpolate;

use crate::solve::{RunResult, Runtime, failure};
use crate::{Crossing, Event, EventSettings, FailureKind, MAX_EVENTS, Sample};

pub(crate) struct Hit<const N: usize> {
    pub id: u32,
    pub sample: Sample<N>,
    pub interpolated: bool,
}

pub(crate) fn first_crossing<const N: usize>(
    runtime: &mut Runtime<'_, N>,
    events: &[Event<'_, N>],
    previous: &mut [f64; MAX_EVENTS],
    start: &Sample<N>,
    end: &Sample<N>,
    settings: EventSettings,
) -> RunResult<Option<Hit<N>>> {
    let mut times = [None; MAX_EVENTS];
    let mut earliest = f64::INFINITY;
    for ((event, prior), time) in events.iter().zip(previous).zip(&mut times) {
        let value = runtime.event(event, end)?;
        if crosses(event.direction, *prior, value) {
            let root = locate(runtime, event, start, end, [*prior, value], settings)?;
            *time = Some(root);
            earliest = earliest.min(root);
        }
        *prior = value;
    }
    for (event, point) in events.iter().zip(times) {
        if let Some(time) = point
            && time - earliest <= settings.time_tolerance
        {
            return Ok(Some(Hit {
                id: event.id,
                sample: interpolate_sample(start, end, time)?,
                interpolated: time != start.seconds && time != end.seconds,
            }));
        }
    }
    Ok(None)
}

fn crosses(direction: Crossing, a: f64, b: f64) -> bool {
    let rising = (a < 0.0 && b >= 0.0) || (a == 0.0 && b > 0.0);
    let falling = (a > 0.0 && b <= 0.0) || (a == 0.0 && b < 0.0);
    match direction {
        Crossing::Either => rising || falling,
        Crossing::Rising => rising,
        Crossing::Falling => falling,
    }
}

fn locate<const N: usize>(
    runtime: &mut Runtime<'_, N>,
    event: &Event<'_, N>,
    start: &Sample<N>,
    end: &Sample<N>,
    signs: [f64; 2],
    settings: EventSettings,
) -> RunResult<f64> {
    let [a, b] = signs;
    if a == 0.0 {
        return Ok(start.seconds);
    }
    if b == 0.0 {
        return Ok(end.seconds);
    }

    let (mut left, mut right) = (start.seconds, end.seconds);
    for _ in 0..settings.max_iterations {
        if right - left <= settings.time_tolerance {
            return Ok(right);
        }
        let center = left + (right - left) * 0.5;
        if center == left || center == right {
            break;
        }
        let value = runtime.event(event, &interpolate_sample(start, end, center)?)?;
        if value == 0.0 {
            return Ok(center);
        }
        if value.is_sign_negative() == a.is_sign_negative() {
            left = center;
        } else {
            right = center;
        }
    }
    if right - left <= settings.time_tolerance {
        return Ok(right);
    }
    Err(failure(
        FailureKind::EventResolution,
        ErrorCode::NumericError,
        "events.timeTolerance",
    ))
}

fn interpolate_sample<const N: usize>(
    start: &Sample<N>,
    end: &Sample<N>,
    seconds: f64,
) -> RunResult<Sample<N>> {
    if seconds == start.seconds {
        return Ok(*start);
    }
    if seconds == end.seconds {
        return Ok(*end);
    }
    let fraction = (seconds - start.seconds) / (end.seconds - start.seconds);
    let mut state = start.state;
    for (value, endpoint) in state.iter_mut().zip(end.state) {
        *value = interpolate(*value, endpoint, fraction).map_err(|_| {
            failure(
                FailureKind::ArithmeticOverflow,
                ErrorCode::NumericError,
                "events.state",
            )
        })?;
    }
    Ok(Sample { seconds, state })
}
