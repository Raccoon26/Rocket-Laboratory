use std::{cell::RefCell, num::NonZeroU32, sync::OnceLock};

use rocket_contracts::{ErrorCode, Fault, Interval, SimulationTime, TimeScale, VERSION, WireUint};
use rocket_numerics::{
    Control, Crossing, EvaluationResult, Event, EventSettings, Execution, Limits, MAX_ATTEMPTS,
    MAX_EVALUATIONS, Method, Problem, Progress, Report, Settings, State, Termination,
};

use crate::education;

pub(crate) const OUTPUT_LEN: usize = 17;
const MAX_SLICE: u32 = 64;

struct Session {
    fixture: u32,
    execution: Execution<'static, 'static, 2>,
}

thread_local! {
    static JOB: RefCell<Option<Session>> = const { RefCell::new(None) };
    static OUTPUT: RefCell<[f64; OUTPUT_LEN]> = const { RefCell::new([0.0; OUTPUT_LEN]) };
    static ERROR: RefCell<String> = const { RefCell::new(String::new()) };
}

struct Passive;
impl Control<2> for Passive {}

fn clock() -> &'static SimulationTime {
    static CLOCK: OnceLock<SimulationTime> = OnceLock::new();
    CLOCK.get_or_init(|| SimulationTime {
        version: VERSION,
        epoch_id: "synthetic-origin".into(),
        scale: TimeScale::Simulation,
        seconds: 0.0,
        valid_seconds: Interval {
            min: 0.0,
            max: 64.0,
            min_inclusive: true,
            max_inclusive: true,
        },
        output_seq: WireUint::new(0).unwrap(),
        event_seq: WireUint::new(0).unwrap(),
    })
}

fn slope(fixture: u32, value: &State<2>) -> State<2> {
    match fixture {
        0 => [value[0], 0.0],
        1 => [value[1], -value[0]],
        _ => [1.0, 0.0],
    }
}

fn ramp_event(_: f64, y: &State<2>) -> EvaluationResult<f64> {
    Ok(y[0] - 0.3)
}

const RAMP_EVENTS: &[Event<'static, 2>] = &[Event {
    id: 1,
    direction: Crossing::Rising,
    evaluate: &ramp_event,
}];

pub(crate) fn set_error(kind: &str, fault: &Fault) {
    ERROR.with_borrow_mut(|error| {
        *error = serde_json::json!({"kind": kind, "fault": fault}).to_string();
    });
}

fn invalid(field: &str, code: ErrorCode) -> u32 {
    set_error("InvalidConfiguration", &Fault::new(code, field));
    0
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_abi() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_version_ptr() -> *const u8 {
    rocket_numerics::ENGINE_VERSION.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_version_len() -> usize {
    rocket_numerics::ENGINE_VERSION.len()
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_start(
    fixture: u32,
    method: u32,
    end: f64,
    step: f64,
    min: f64,
    max: f64,
    absolute: f64,
    relative: f64,
    attempts: u32,
    rhs: u32,
) -> u32 {
    engine_start_input(
        0, fixture, method, end, step, min, max, absolute, relative, attempts, rhs,
    )
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_start_input(
    input_length: usize,
    fixture: u32,
    method: u32,
    end: f64,
    step: f64,
    min: f64,
    max: f64,
    absolute: f64,
    relative: f64,
    attempts: u32,
    rhs: u32,
) -> u32 {
    if JOB.with_borrow(Option::is_some) || education::active() {
        return invalid("execution", ErrorCode::InvalidPayload);
    }
    let education_fixture = rocket_physics::Fixture::from_abi(fixture);
    if input_length != 0 && education_fixture.is_none() {
        return invalid("profile", ErrorCode::InvalidId);
    }
    if (fixture > 2 && education_fixture.is_none())
        || !end.is_finite()
        || !(0.0..=64.0).contains(&end)
    {
        return invalid("fixture", ErrorCode::InvalidRange);
    }
    if !(1..=MAX_ATTEMPTS).contains(&attempts) || !(1..=MAX_EVALUATIONS).contains(&rhs) {
        return invalid("limits", ErrorCode::InvalidRange);
    }
    let method = match method {
        0 if step.is_finite() && step > 0.0 => Method::FixedRk4 { step },
        1 if min.is_finite()
            && max.is_finite()
            && min > 0.0
            && (min..=max).contains(&step)
            && absolute.is_finite()
            && absolute > 0.0
            && (0.0..=1.0).contains(&relative) =>
        {
            Method::AdaptiveRk4 {
                initial_step: step,
                min_step: min,
                max_step: max,
                absolute: [absolute; 2],
                relative,
            }
        }
        _ => return invalid("method", ErrorCode::InvalidRange),
    };
    let limits = Limits {
        attempts,
        derivative_evaluations: rhs,
        event_evaluations: 200_000,
    };
    ERROR.with_borrow_mut(String::clear);
    if let Some(fixture) = education_fixture {
        let model = if input_length == 0 {
            fixture.model()
        } else {
            crate::inputs::model(input_length, fixture)
        };
        return match model {
            Ok(model) => u32::from(education::start(model, method, limits, end)),
            Err(fault) => {
                set_error("InvalidInitialState", &fault);
                0
            }
        };
    }
    let problem = Problem {
        time: clock(),
        end_seconds: end,
        initial: if fixture == 2 { [0.0, 0.0] } else { [1.0, 0.0] },
        settings: Settings {
            method,
            limits,
            state_bounds: None,
            event: EventSettings::default(),
        },
        validation_reference: Some(match fixture {
            0 => "analytic/exponential-v1",
            1 => "analytic/harmonic-v1",
            _ => "analytic/ramp-event-v1",
        }),
    };
    let events = if fixture == 2 { RAMP_EVENTS } else { &[] };
    JOB.with_borrow_mut(|slot| {
        *slot = Some(Session {
            fixture,
            execution: Execution::new(problem, events),
        })
    });
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_advance(attempts: u32) -> u32 {
    let Some(attempts) = NonZeroU32::new(attempts).filter(|count| count.get() <= MAX_SLICE) else {
        return invalid("slice", ErrorCode::InvalidRange);
    };
    if education::active() {
        education::advance(attempts);
        return 1;
    }
    JOB.with_borrow_mut(|slot| {
        let Some(session) = slot else {
            return invalid("execution", ErrorCode::InvalidPayload);
        };
        let fixture = session.fixture;
        session
            .execution
            .advance(attempts, &mut |_, y| Ok(slope(fixture, y)), &mut Passive);
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_cancel() {
    education::cancel();
    JOB.with_borrow_mut(|slot| {
        if let Some(session) = slot {
            session.execution.cancel();
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_snapshot() -> *const f64 {
    let out = education::compact().or_else(|| {
        JOB.with_borrow(|slot| {
            let session = slot.as_ref()?;
            Some(compact(
                session.execution.progress(),
                session.execution.result(),
                |state| [state[0], state[1], slope(session.fixture, state)[0]],
            ))
        })
    });
    out.map_or(std::ptr::null(), |out| {
        OUTPUT.with_borrow_mut(|output| {
            *output = out;
            output.as_ptr()
        })
    })
}

pub(crate) fn compact<const N: usize>(
    progress: Progress<N>,
    report: Option<&Report<'_, N>>,
    values: impl FnOnce(&State<N>) -> [f64; 3],
) -> [f64; OUTPUT_LEN] {
    let (status, event, interpolated) = match report {
        None => (0.0, -1.0, false),
        Some(report) => match &report.termination {
            Termination::EndReached => (1.0, -1.0, false),
            Termination::Cancelled => (2.0, -1.0, false),
            Termination::Event { id } => (4.0, f64::from(*id), report.warnings[1].is_some()),
            Termination::Failed(error) => {
                set_error(&format!("{:?}", error.kind), &error.fault);
                (3.0, -1.0, false)
            }
        },
    };
    let mut out = [0.0; OUTPUT_LEN];
    out[0] = status;
    if let Some(point) = progress.last {
        out[1] = 1.0;
        out[2] = point.seconds;
        out[3..6].copy_from_slice(&values(&point.state));
    }
    let work = progress.work;
    out[6..11].copy_from_slice(
        &[
            work.attempts,
            work.accepted,
            work.rejected,
            work.derivative_evaluations,
            work.event_evaluations,
        ]
        .map(f64::from),
    );
    out[11] = progress.max_accepted_scaled_error.unwrap_or(-1.0);
    out[12..15].copy_from_slice(&progress.last_error.map_or([-1.0; 3], |estimate| {
        [
            estimate.component_abs[0],
            estimate.component_abs[1],
            estimate.max_scaled,
        ]
    }));
    out[15] = event;
    out[16] = f64::from(interpolated as u8);
    out
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_error_ptr() -> *const u8 {
    ERROR.with_borrow(|error| error.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_error_len() -> usize {
    ERROR.with_borrow(String::len)
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_reset() {
    education::reset();
    JOB.with_borrow_mut(|slot| *slot = None);
    ERROR.with_borrow_mut(|error| *error = String::new());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn abi_matches_native_continuous_solver_across_adaptive_slices_and_an_event() {
        for fixture in [0, 1, 2] {
            engine_reset();
            assert_eq!(
                engine_start(
                    fixture, 1, 2.0, 0.2, 1e-9, 0.4, 1e-12, 1e-12, 10_000, 120_000
                ),
                1
            );
            JOB.with_borrow_mut(|slot| {
                let mut run = slot.take().unwrap();
                let mut derivative = |_: f64, y: &State<2>| Ok(slope(fixture, y));
                loop {
                    if run
                        .execution
                        .advance(NonZeroU32::MIN, &mut derivative, &mut Passive)
                    {
                        break;
                    }
                }
                let obtained = run.execution.result().unwrap();
                let settings = obtained.settings;
                let native = rocket_numerics::solve(
                    &Problem {
                        time: clock(),
                        end_seconds: 2.0,
                        initial: if fixture == 2 { [0.0, 0.0] } else { [1.0, 0.0] },
                        settings,
                        validation_reference: obtained.validation_reference,
                    },
                    derivative,
                    if fixture == 2 { RAMP_EVENTS } else { &[] },
                );
                assert_eq!(*obtained, native);
                let last = native.last.unwrap();
                let expected = match fixture {
                    0 => [2.0_f64.exp(), 0.0],
                    1 => [2.0_f64.cos(), -2.0_f64.sin()],
                    _ => [0.3, 0.0],
                };
                let tolerance = if fixture == 2 { 1e-9 } else { 3e-9 };
                assert!(
                    last.state
                        .iter()
                        .zip(expected)
                        .all(|(value, reference)| (value - reference).abs() < tolerance)
                );
                println!(
                    "native fixture={fixture} t={:.17} values={:?} work={:?}",
                    last.seconds, last.state, native.work
                );
            });
        }
    }

    #[test]
    fn reset_releases_active_slot_and_cancel_preserves_approved_state() {
        engine_reset();
        assert_eq!(
            engine_start(0, 0, 1.0, 0.01, 0.0, 0.0, 0.0, 0.0, 500, 2_000),
            1
        );
        assert_eq!(engine_advance(10), 1);
        let before = JOB.with_borrow(|slot| slot.as_ref().unwrap().execution.progress());
        engine_cancel();
        JOB.with_borrow(|slot| {
            let final_report = slot.as_ref().unwrap().execution.result().unwrap();
            assert_eq!(final_report.termination, Termination::Cancelled);
            assert_eq!(final_report.last, before.last);
            assert_eq!(final_report.work, before.work);
        });
        engine_reset();
        assert!(engine_snapshot().is_null());
    }
}
