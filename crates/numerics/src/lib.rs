//! Bounded CPU f64 initial-value solvers and independent reference diagnostics.

mod events;
mod rk;
mod solve;
mod verification;

use rocket_contracts::{ErrorCode, Fault, SimulationTime};
use rocket_math::Bounds;

pub use solve::{Execution, Progress, solve, solve_with_control};
pub use verification::{ObservedOrder, observed_order, scaled_reference_error};

pub const ENGINE_VERSION: &str = env!("CARGO_PKG_VERSION");
pub const MAX_COMPONENTS: usize = 128;
pub const MAX_EVENTS: usize = 16;
pub const MAX_ATTEMPTS: u32 = 1_000_000;
pub const MAX_EVALUATIONS: u32 = 16_000_000;
pub const MAX_EVENT_ITERATIONS: u32 = 128;

pub type State<const N: usize> = [f64; N];
pub type EvaluationResult<T> = Result<T, EvaluationError>;

#[derive(Debug, Clone, PartialEq)]
pub enum EvaluationError {
    Domain(Fault),
    Singularity(Fault),
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Method<const N: usize> {
    FixedRk4 {
        step: f64,
    },
    AdaptiveRk4 {
        initial_step: f64,
        min_step: f64,
        max_step: f64,
        absolute: State<N>,
        relative: f64,
    },
}

impl<const N: usize> Method<N> {
    pub const fn id(self) -> &'static str {
        match self {
            Self::FixedRk4 { .. } => "rk4-fixed",
            Self::AdaptiveRk4 { .. } => "rk4-step-doubling",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limits {
    pub attempts: u32,
    pub derivative_evaluations: u32,
    pub event_evaluations: u32,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            attempts: 10_000,
            derivative_evaluations: 120_000,
            event_evaluations: 20_000,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct EventSettings {
    pub time_tolerance: f64,
    pub max_iterations: u32,
}

impl Default for EventSettings {
    fn default() -> Self {
        Self {
            time_tolerance: 1e-9,
            max_iterations: 64,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Settings<const N: usize> {
    pub method: Method<N>,
    pub limits: Limits,
    /// Optional hard domain/divergence guard for each component, including stages.
    pub state_bounds: Option<[Bounds; N]>,
    pub event: EventSettings,
}

#[derive(Debug, Clone, Copy)]
pub struct Problem<'a, const N: usize> {
    pub time: &'a SimulationTime,
    pub end_seconds: f64,
    pub initial: State<N>,
    pub settings: Settings<N>,
    /// Identifier of an independent reference, supplied by the caller when applicable.
    pub validation_reference: Option<&'a str>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Crossing {
    Either,
    Rising,
    Falling,
}

pub type EventFunction<'a, const N: usize> = dyn Fn(f64, &State<N>) -> EvaluationResult<f64> + 'a;

pub struct Event<'a, const N: usize> {
    pub id: u32,
    pub direction: Crossing,
    pub evaluate: &'a EventFunction<'a, N>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Sample<const N: usize> {
    pub seconds: f64,
    pub state: State<N>,
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct Work {
    pub attempts: u32,
    pub accepted: u32,
    pub rejected: u32,
    pub derivative_evaluations: u32,
    pub event_evaluations: u32,
}

pub trait Control<const N: usize> {
    fn cancelled(&mut self) -> bool {
        false
    }
    fn accepted(&mut self, _sample: &Sample<N>, _work: Work) {}

    /// Optional domain check before a sample replaces the last approved state.
    fn validate_sample(
        &mut self,
        _previous: Option<&Sample<N>>,
        _candidate: &Sample<N>,
    ) -> EvaluationResult<()> {
        Ok(())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FailureKind {
    InvalidConfiguration,
    InvalidInitialState,
    InvalidTime,
    TimeOutsideDomain,
    TimeStalled,
    StateOutsideDomain,
    NonFiniteDerivative,
    NonFiniteEvent,
    ArithmeticOverflow,
    Callback,
    Singularity,
    ToleranceNotMet,
    EventResolution,
    AttemptLimit,
    DerivativeLimit,
    EventLimit,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Failure {
    pub kind: FailureKind,
    pub fault: Fault,
}

impl Failure {
    fn new(kind: FailureKind, code: ErrorCode, field: &str) -> Self {
        Self {
            kind,
            fault: Fault::new(code, field),
        }
    }

    fn evaluation(cause: EvaluationError) -> Self {
        let (kind, fault) = match cause {
            EvaluationError::Domain(fault) => (FailureKind::Callback, fault),
            EvaluationError::Singularity(fault) => (FailureKind::Singularity, fault),
        };
        if fault.validate().is_err() {
            return Self::new(
                FailureKind::Callback,
                ErrorCode::InvalidPayload,
                "callback.fault",
            );
        }
        Self { kind, fault }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum Termination {
    EndReached,
    Event { id: u32 },
    Cancelled,
    Failed(Failure),
}

impl From<Failure> for Termination {
    fn from(value: Failure) -> Self {
        Self::Failed(value)
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ErrorEstimate<const N: usize> {
    pub component_abs: State<N>,
    pub max_scaled: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LocalControl {
    NotMeasured,
    Satisfied,
    ToleranceNotMet,
    Interrupted,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Warning {
    FixedStepHasNoLocalEstimate,
    EventStateInterpolated,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Report<'a, const N: usize> {
    pub engine_version: &'static str,
    pub method_id: &'static str,
    pub settings: Settings<N>,
    pub requested_end_seconds: f64,
    pub last: Option<Sample<N>>,
    pub termination: Termination,
    pub work: Work,
    /// Most recent adaptive estimate, including a rejected trial if it was the last.
    pub last_error: Option<ErrorEstimate<N>>,
    pub max_accepted_scaled_error: Option<f64>,
    pub local_control: LocalControl,
    pub warnings: [Option<Warning>; 2],
    pub validation_reference: Option<&'a str>,
    time: &'a SimulationTime,
}

impl<const N: usize> Report<'_, N> {
    /// Stamps the last committed calculation time into the shared clock.
    /// Output and event sequence numbers stay under the caller's ownership.
    pub fn scientific_time(&self) -> Option<SimulationTime> {
        let mut stamp = self.time.clone();
        stamp.seconds = self.last?.seconds;
        Some(stamp)
    }
}
