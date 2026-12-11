use std::{cell::RefCell, num::NonZeroU32, sync::OnceLock};

use rocket_contracts::{ErrorCode, Fault, SimulationTime};
use rocket_numerics::{EventSettings, Execution, Limits, Method, Settings};
use rocket_physics::{COMPONENTS, Fixture, Model, education_clock};

use crate::engine::{OUTPUT_LEN, set_error};

const MAX_BYTES: usize = 4096;

struct Session {
    model: Model,
    execution: Execution<'static, 'static, COMPONENTS>,
}

thread_local! {
    static JOB: RefCell<Option<Session>> = const { RefCell::new(None) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn clock() -> &'static SimulationTime {
    static CLOCK: OnceLock<SimulationTime> = OnceLock::new();
    CLOCK.get_or_init(education_clock)
}

pub fn active() -> bool {
    JOB.with_borrow(Option::is_some)
}

pub fn start(fixture: Fixture, method: Method<2>, limits: Limits, end: f64) -> bool {
    let method = match method {
        Method::FixedRk4 { step } => Method::FixedRk4 { step },
        Method::AdaptiveRk4 {
            initial_step,
            min_step,
            max_step,
            absolute,
            relative,
        } => Method::AdaptiveRk4 {
            initial_step,
            min_step,
            max_step,
            absolute: [absolute[0]; COMPONENTS],
            relative,
        },
    };
    let settings = Settings {
        method,
        limits,
        state_bounds: None,
        event: EventSettings::default(),
    };
    let model = match fixture.model() {
        Ok(model) => model,
        Err(fault) => {
            set_error("InvalidInitialState", &fault);
            return false;
        }
    };
    let problem = match model.problem(clock(), end, settings, Some(model.metadata().reference)) {
        Ok(problem) => problem,
        Err(fault) => {
            set_error("InvalidConfiguration", &fault);
            return false;
        }
    };
    JOB.with_borrow_mut(|slot| {
        *slot = Some(Session {
            model,
            execution: Execution::new(problem, &[]),
        })
    });
    true
}

pub fn advance(attempts: NonZeroU32) {
    JOB.with_borrow_mut(|slot| {
        if let Some(Session { model, execution }) = slot {
            let mut checker = &*model;
            execution.advance(
                attempts,
                &mut |_, state| model.derivative(state),
                &mut checker,
            );
        }
    });
}

pub fn cancel() {
    JOB.with_borrow_mut(|slot| {
        if let Some(session) = slot {
            session.execution.cancel();
        }
    });
}

pub fn compact() -> Option<[f64; OUTPUT_LEN]> {
    JOB.with_borrow(|slot| {
        let session = slot.as_ref()?;
        Some(compact_progress(session))
    })
}

fn compact_progress(session: &Session) -> [f64; OUTPUT_LEN] {
    crate::engine::compact(
        session.execution.progress(),
        session.execution.result(),
        |state| [state[0], state[1], 0.0],
    )
}

pub fn reset() {
    JOB.with_borrow_mut(|slot| *slot = None);
    OUTPUT.with_borrow_mut(|output| *output = Vec::new());
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_education_snapshot_ptr() -> *const u8 {
    JOB.with_borrow(|slot| {
        let Some(session) = slot else { return std::ptr::null() };
        let progress = session.execution.progress();
        let Some(sample) = progress.last else { return std::ptr::null() };
        let snapshot = match session.model.snapshot("education", clock(), &sample, progress.work.accepted) {
            Ok(snapshot) => snapshot,
            Err(fault) => {
                set_error("InvalidModelSnapshot", &fault);
                return std::ptr::null();
            }
        };
        let metadata = session.model.metadata();
        let occupied = session.model.component_count();
        let payload = serde_json::json!({
            "primary": snapshot.primary,
            "companion": snapshot.companion,
            "modelId": metadata.id,
            "modelVersion": metadata.version,
            "componentErrors": progress.last_error.as_ref().map(|error| &error.component_abs[..occupied]),
        });
        OUTPUT.with_borrow_mut(|output| {
            output.clear();
            if serde_json::to_writer(&mut *output, &payload).is_err() || output.len() > MAX_BYTES {
                output.clear();
                set_error("InvalidModelSnapshot", &Fault::new(ErrorCode::LimitExceeded, "snapshot"));
                return std::ptr::null();
            }
            output.as_ptr()
        })
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn engine_education_snapshot_len() -> usize {
    OUTPUT.with_borrow(Vec::len)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::{engine_advance, engine_cancel, engine_reset, engine_start};
    use rocket_contracts::ScienceState;
    use rocket_numerics::{Termination, solve_with_control};

    #[test]
    fn all_registered_fixtures_match_the_native_science_state_and_work() {
        for id in 3..=8 {
            engine_reset();
            assert_eq!(
                engine_start(id, 1, 0.75, 0.02, 1e-8, 0.04, 1e-12, 1e-12, 1000, 12_000),
                1
            );
            assert_eq!(
                engine_start(0, 0, 1.0, 0.125, 0.0, 0.0, 0.0, 0.0, 100, 1000),
                0
            );
            loop {
                assert_eq!(engine_advance(3), 1);
                if compact().unwrap()[0] != 0.0 {
                    break;
                }
            }
            let model = Fixture::from_abi(id).unwrap().model().unwrap();
            let settings =
                JOB.with_borrow(|job| job.as_ref().unwrap().execution.result().unwrap().settings);
            let problem = model
                .problem(clock(), 0.75, settings, Some(model.metadata().reference))
                .unwrap();
            let mut guard = &model;
            let expected =
                solve_with_control(&problem, |_, y| model.derivative(y), &[], &mut guard);
            assert_eq!(expected.termination, Termination::EndReached);
            assert_eq!(
                compact().unwrap()[9],
                f64::from(expected.work.derivative_evaluations)
            );
            let sample = expected.last.unwrap();
            let expected = model
                .snapshot("education", clock(), &sample, expected.work.accepted)
                .unwrap();
            assert!(!engine_education_snapshot_ptr().is_null());
            let wire: serde_json::Value =
                OUTPUT.with_borrow(|buffer| serde_json::from_slice(buffer).unwrap());
            let primary = ScienceState::from_json(&wire["primary"].to_string()).unwrap();
            let companion = (!wire["companion"].is_null())
                .then(|| ScienceState::from_json(&wire["companion"].to_string()).unwrap());
            assert_eq!(primary, expected.primary);
            assert_eq!(companion, expected.companion);
            assert!(engine_education_snapshot_len() <= MAX_BYTES);
        }
        engine_reset();
    }

    #[test]
    fn cancelling_and_resetting_release_the_shared_abi_slot_without_replacing_the_last_sample() {
        engine_reset();
        assert_eq!(
            engine_start(7, 0, 2.0, 0.02, 0.0, 0.0, 0.0, 0.0, 1000, 10_000),
            1
        );
        assert_eq!(engine_advance(3), 1);
        let before = compact().unwrap();
        engine_cancel();
        let after = compact().unwrap();
        assert_eq!(after[0], 2.0);
        assert_eq!(before[1..], after[1..]);
        engine_reset();
        assert!(engine_education_snapshot_ptr().is_null());
        assert_eq!(engine_education_snapshot_len(), 0);
        assert_eq!(
            engine_start(9, 0, 1.0, 0.02, 0.0, 0.0, 0.0, 0.0, 1000, 10_000),
            0
        );
        assert_eq!(
            engine_start(0, 0, 1.0, 0.02, 0.0, 0.0, 0.0, 0.0, 1000, 10_000),
            1
        );
        engine_reset();
    }
}
