//! Analytic synthetic references. The target integrator never supplies reference values.
use rocket_contracts::{Interval, SimulationTime, TimeScale, VERSION, WireUint};
use rocket_numerics::{EvaluationResult, EventSettings, Limits, Method, Problem, Settings, State};

pub const EXPONENTIAL_REFERENCE: &str = "analytic/exponential-v1";

pub fn clock(start: f64, min: f64, max: f64, include_max: bool) -> SimulationTime {
    SimulationTime {
        version: VERSION,
        epoch_id: "synthetic-origin".into(),
        scale: TimeScale::Simulation,
        seconds: start,
        valid_seconds: Interval {
            min,
            max,
            min_inclusive: true,
            max_inclusive: include_max,
        },
        output_seq: WireUint::new(3).unwrap(),
        event_seq: WireUint::new(1).unwrap(),
    }
}

pub fn fixed<const N: usize>(
    time: &SimulationTime,
    end: f64,
    initial: State<N>,
    step: f64,
) -> Problem<'_, N> {
    Problem {
        time,
        end_seconds: end,
        initial,
        settings: Settings {
            method: Method::FixedRk4 { step },
            limits: Limits::default(),
            state_bounds: None,
            event: EventSettings::default(),
        },
        validation_reference: None,
    }
}

pub fn adaptive<const N: usize>(
    time: &SimulationTime,
    end: f64,
    initial: State<N>,
    absolute: State<N>,
    relative: f64,
) -> Problem<'_, N> {
    let mut problem = fixed(time, end, initial, 0.5);
    problem.settings.method = Method::AdaptiveRk4 {
        initial_step: 0.5,
        min_step: 1e-9,
        max_step: 0.5,
        absolute,
        relative,
    };
    problem
}

pub fn exponential(_time: f64, state: &State<1>) -> EvaluationResult<State<1>> {
    Ok(*state)
}
