use rocket_contracts::ErrorCode;
use rocket_math::{Bounds, Vector};

use crate::{events, rk, *};

pub(crate) type RunResult<T> = Result<T, Termination>;
type Derivative<'a, const N: usize> = dyn FnMut(f64, &State<N>) -> EvaluationResult<State<N>> + 'a;

pub(crate) struct Runtime<'a, const N: usize> {
    derivative: &'a mut Derivative<'a, N>,
    control: &'a mut dyn Control<N>,
    bounds: Option<&'a [Bounds; N]>,
    limits: Limits,
    work: Work,
}

impl<const N: usize> Runtime<'_, N> {
    fn check_cancelled(&mut self) -> RunResult<()> {
        if self.control.cancelled() {
            Err(Termination::Cancelled)
        } else {
            Ok(())
        }
    }

    fn begin_attempt(&mut self) -> RunResult<()> {
        self.check_cancelled()?;
        if self.work.attempts >= self.limits.attempts {
            return Err(failure(
                FailureKind::AttemptLimit,
                ErrorCode::LimitExceeded,
                "work.attempts",
            ));
        }
        self.work.attempts += 1;
        Ok(())
    }

    pub(crate) fn state(&self, values: State<N>) -> RunResult<State<N>> {
        Vector::new(values).map_err(|_| {
            failure(
                FailureKind::ArithmeticOverflow,
                ErrorCode::NumericError,
                "state",
            )
        })?;
        if let Some(bounds) = self.bounds {
            for (bound, value) in bounds.iter().zip(values) {
                if !bound.contains(value).unwrap_or(false) {
                    return Err(failure(
                        FailureKind::StateOutsideDomain,
                        ErrorCode::OutOfRange,
                        "state",
                    ));
                }
            }
        }
        Ok(values)
    }

    pub(crate) fn rhs(&mut self, time: f64, state: &State<N>) -> RunResult<State<N>> {
        self.check_cancelled()?;
        if self.work.derivative_evaluations >= self.limits.derivative_evaluations {
            return Err(failure(
                FailureKind::DerivativeLimit,
                ErrorCode::LimitExceeded,
                "work.derivativeEvaluations",
            ));
        }
        self.work.derivative_evaluations += 1;
        let output = (self.derivative)(time, state).map_err(Failure::evaluation)?;
        Vector::new(output).map_err(|_| {
            failure(
                FailureKind::NonFiniteDerivative,
                ErrorCode::NumericError,
                "derivative",
            )
        })?;
        Ok(output)
    }

    pub(crate) fn event(&mut self, event: &Event<'_, N>, sample: &Sample<N>) -> RunResult<f64> {
        self.check_cancelled()?;
        if self.work.event_evaluations >= self.limits.event_evaluations {
            return Err(failure(
                FailureKind::EventLimit,
                ErrorCode::LimitExceeded,
                "work.eventEvaluations",
            ));
        }
        self.work.event_evaluations += 1;
        let value = (event.evaluate)(sample.seconds, &sample.state).map_err(Failure::evaluation)?;
        if !value.is_finite() {
            return Err(failure(
                FailureKind::NonFiniteEvent,
                ErrorCode::NumericError,
                "event.value",
            ));
        }
        Ok(value)
    }
}

pub(crate) fn failure(kind: FailureKind, code: ErrorCode, field: &str) -> Termination {
    Failure::new(kind, code, field).into()
}

pub(crate) fn stalled() -> Termination {
    failure(
        FailureKind::TimeStalled,
        ErrorCode::NumericError,
        "time.progress",
    )
}

struct NoControl;
impl<const N: usize> Control<N> for NoControl {}

pub fn solve<'a, const N: usize>(
    problem: &Problem<'a, N>,
    derivative: impl FnMut(f64, &State<N>) -> EvaluationResult<State<N>>,
    conditions: &[Event<'_, N>],
) -> Report<'a, N> {
    solve_with_control(problem, derivative, conditions, &mut NoControl)
}

pub fn solve_with_control<'a, const N: usize>(
    problem: &Problem<'a, N>,
    mut derivative: impl FnMut(f64, &State<N>) -> EvaluationResult<State<N>>,
    conditions: &[Event<'_, N>],
    control: &mut dyn Control<N>,
) -> Report<'a, N> {
    let mut execution = Execution::new(*problem, conditions);
    execution.advance(std::num::NonZeroU32::MAX, &mut derivative, control);
    execution.report
}

/// Persistent, bounded IVP session. Call advance with the same derivative between slices.
pub struct Execution<'a, 'events, const N: usize> {
    problem: Problem<'a, N>,
    conditions: &'events [Event<'events, N>],
    report: Report<'a, N>,
    proposed: Option<f64>,
    event_values: [f64; MAX_EVENTS],
    finished: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Progress<const N: usize> {
    pub last: Option<Sample<N>>,
    pub work: Work,
    pub last_error: Option<ErrorEstimate<N>>,
    pub max_accepted_scaled_error: Option<f64>,
}

impl<'a, 'events, const N: usize> Execution<'a, 'events, N> {
    pub fn new(problem: Problem<'a, N>, conditions: &'events [Event<'events, N>]) -> Self {
        let report = Report {
            engine_version: ENGINE_VERSION,
            method_id: problem.settings.method.id(),
            settings: problem.settings,
            requested_end_seconds: problem.end_seconds,
            last: None,
            termination: Termination::EndReached,
            work: Work::default(),
            last_error: None,
            max_accepted_scaled_error: None,
            local_control: LocalControl::NotMeasured,
            warnings: [
                matches!(problem.settings.method, Method::FixedRk4 { .. })
                    .then_some(Warning::FixedStepHasNoLocalEstimate),
                None,
            ],
            validation_reference: problem.validation_reference,
            time: problem.time,
        };
        Self {
            problem,
            conditions,
            report,
            proposed: None,
            event_values: [0.0; MAX_EVENTS],
            finished: false,
        }
    }

    /// Returns true only after a terminal result is available.
    pub fn advance(
        &mut self,
        attempts: std::num::NonZeroU32,
        derivative: &mut impl FnMut(f64, &State<N>) -> EvaluationResult<State<N>>,
        control: &mut dyn Control<N>,
    ) -> bool {
        if self.finished {
            return true;
        }
        let mut runtime = Runtime {
            derivative,
            control,
            bounds: self.problem.settings.state_bounds.as_ref(),
            limits: self.problem.settings.limits,
            work: self.report.work,
        };
        let status = run(
            &self.problem,
            self.conditions,
            &mut runtime,
            &mut self.report,
            &mut self.proposed,
            &mut self.event_values,
            attempts.get(),
        );
        self.report.work = runtime.work;
        match status {
            Ok(None) => {}
            Ok(Some(stop)) | Err(stop) => self.finish(stop),
        }
        self.finished
    }

    pub fn progress(&self) -> Progress<N> {
        Progress {
            last: self.report.last,
            work: self.report.work,
            last_error: self.report.last_error,
            max_accepted_scaled_error: self.report.max_accepted_scaled_error,
        }
    }

    pub fn result(&self) -> Option<&Report<'a, N>> {
        self.finished.then_some(&self.report)
    }

    /// Cancels at a slice boundary, preserving any last accepted state and all work.
    pub fn cancel(&mut self) {
        if !self.finished {
            self.finish(Termination::Cancelled);
        }
    }

    fn finish(&mut self, termination: Termination) {
        self.report.local_control = match (&termination, self.report.max_accepted_scaled_error) {
            (Termination::Failed(error), _) if error.kind == FailureKind::ToleranceNotMet => {
                LocalControl::ToleranceNotMet
            }
            (Termination::Cancelled | Termination::Failed(_), _) => LocalControl::Interrupted,
            (_, Some(_)) => LocalControl::Satisfied,
            (_, None) => LocalControl::NotMeasured,
        };
        self.report.termination = termination;
        self.finished = true;
    }
}

fn run<const N: usize>(
    problem: &Problem<'_, N>,
    conditions: &[Event<'_, N>],
    runtime: &mut Runtime<'_, N>,
    report: &mut Report<'_, N>,
    proposed: &mut Option<f64>,
    values: &mut [f64; MAX_EVENTS],
    mut remaining: u32,
) -> RunResult<Option<Termination>> {
    let start = problem.time.seconds;
    let end = problem.end_seconds;
    let mut now = if let Some(current) = report.last {
        current
    } else {
        *proposed = Some(validate_configuration(problem, conditions)?);
        let initial = Sample {
            seconds: start,
            state: runtime.state(problem.initial)?,
        };
        runtime
            .control
            .validate_sample(None, &initial)
            .map_err(Failure::evaluation)?;
        report.last = Some(initial);
        runtime.check_cancelled()?;
        for (event, previous) in conditions.iter().zip(&mut *values) {
            *previous = runtime.event(event, &initial)?;
            runtime.check_cancelled()?;
            if *previous == 0.0 && event.direction == Crossing::Either {
                return Ok(Some(Termination::Event { id: event.id }));
            }
        }
        initial
    };

    while now.seconds < end {
        if remaining == 0 {
            return Ok(None);
        }
        remaining -= 1;
        runtime.begin_attempt()?;
        let next = match problem.settings.method {
            Method::FixedRk4 { step } => {
                let grid = step.mul_add(f64::from(runtime.work.attempts), start);
                validate_endpoint(now.seconds, end, grid.min(end))?
            }
            Method::AdaptiveRk4 { .. } => {
                endpoint(now.seconds, end, proposed.expect("validated step"))?
            }
        };
        let dt = next - now.seconds;
        let trial = rk::attempt(runtime, problem.settings.method, &now, next)?;
        if let Some(estimate) = trial.error {
            report.last_error = Some(estimate);
            let Method::AdaptiveRk4 {
                min_step, max_step, ..
            } = problem.settings.method
            else {
                unreachable!("only adaptive trials produce an estimate");
            };
            let factor = if estimate.max_scaled == 0.0 {
                5.0
            } else {
                (0.9 * estimate.max_scaled.powf(-0.2)).clamp(0.2, 5.0)
            };
            let suggestion = if factor >= max_step / dt {
                max_step
            } else {
                (dt * factor).max(min_step)
            };
            *proposed = Some(suggestion);
            if estimate.max_scaled > 1.0 {
                runtime.work.rejected += 1;
                if dt <= min_step {
                    return Err(failure(
                        FailureKind::ToleranceNotMet,
                        ErrorCode::NumericError,
                        "method.minStep",
                    ));
                }
                if suggestion >= dt || endpoint(now.seconds, end, suggestion)? >= next {
                    return Err(stalled());
                }
                continue;
            }
        }

        let candidate = Sample {
            seconds: next,
            state: trial.state,
        };
        let event = events::first_crossing(
            runtime,
            conditions,
            values,
            &now,
            &candidate,
            problem.settings.event,
        )?;
        runtime.check_cancelled()?;
        if let Some(hit) = &event
            && hit.sample.seconds == now.seconds
        {
            return Ok(Some(Termination::Event { id: hit.id }));
        }
        let approved = event.as_ref().map_or(candidate, |hit| hit.sample);
        runtime
            .control
            .validate_sample(Some(&now), &approved)
            .map_err(Failure::evaluation)?;
        if let Some(estimate) = trial.error {
            report.max_accepted_scaled_error = Some(
                report
                    .max_accepted_scaled_error
                    .unwrap_or(0.0)
                    .max(estimate.max_scaled),
            );
        }
        runtime.work.accepted += 1;
        now = approved;
        report.last = Some(now);
        runtime.control.accepted(&now, runtime.work);
        if let Some(hit) = event {
            if hit.interpolated {
                report.warnings[1] = Some(Warning::EventStateInterpolated);
            }
            return Ok(Some(Termination::Event { id: hit.id }));
        }
    }
    Ok(Some(Termination::EndReached))
}

fn endpoint(start: f64, end: f64, step: f64) -> RunResult<f64> {
    let next = if step >= end - start {
        end
    } else {
        start + step
    };
    validate_endpoint(start, end, next)
}

fn validate_endpoint(start: f64, end: f64, next: f64) -> RunResult<f64> {
    if next <= start || !next.is_finite() {
        return Err(stalled());
    }
    Ok(if next.next_up() >= end { end } else { next })
}

fn validate_configuration<const N: usize>(
    problem: &Problem<'_, N>,
    conditions: &[Event<'_, N>],
) -> RunResult<f64> {
    let invalid = |field| {
        failure(
            FailureKind::InvalidConfiguration,
            ErrorCode::InvalidRange,
            field,
        )
    };
    if N == 0 || N > MAX_COMPONENTS {
        return Err(invalid("state.dimension"));
    }
    if conditions.len() > MAX_EVENTS {
        return Err(invalid("events.count"));
    }
    for (index, event) in conditions.iter().enumerate() {
        if conditions[..index]
            .iter()
            .any(|earlier| earlier.id == event.id)
        {
            return Err(invalid("events.id"));
        }
    }
    if problem
        .validation_reference
        .is_some_and(|value| value.is_empty() || value.len() > 160)
    {
        return Err(invalid("validationReference"));
    }
    problem.time.validate().map_err(|fault| Failure {
        kind: FailureKind::InvalidTime,
        fault,
    })?;
    let interval = &problem.time.valid_seconds;
    let bounds = Bounds::new(
        interval.min,
        interval.max,
        interval.min_inclusive,
        interval.max_inclusive,
    )
    .map_err(|_| {
        failure(
            FailureKind::InvalidTime,
            ErrorCode::InvalidRange,
            "time.validSeconds",
        )
    })?;
    if !problem.end_seconds.is_finite() || problem.end_seconds < problem.time.seconds {
        return Err(failure(
            FailureKind::InvalidTime,
            ErrorCode::InvalidRange,
            "time.end",
        ));
    }
    if !bounds.contains(problem.end_seconds).unwrap_or(false) {
        return Err(failure(
            FailureKind::TimeOutsideDomain,
            ErrorCode::OutOfRange,
            "time.end",
        ));
    }
    if !(problem.end_seconds - problem.time.seconds).is_finite() {
        return Err(failure(
            FailureKind::ArithmeticOverflow,
            ErrorCode::NumericError,
            "time.span",
        ));
    }
    Vector::new(problem.initial).map_err(|_| {
        failure(
            FailureKind::InvalidInitialState,
            ErrorCode::InvalidPayload,
            "state.initial",
        )
    })?;
    let limits = problem.settings.limits;
    if !(1..=MAX_ATTEMPTS).contains(&limits.attempts)
        || !(1..=MAX_EVALUATIONS).contains(&limits.derivative_evaluations)
        || limits.event_evaluations > MAX_EVALUATIONS
    {
        return Err(invalid("limits"));
    }
    let event = problem.settings.event;
    if !positive(event.time_tolerance)
        || !(1..=MAX_EVENT_ITERATIONS).contains(&event.max_iterations)
    {
        return Err(invalid("events.settings"));
    }

    match problem.settings.method {
        Method::FixedRk4 { step } if positive(step) => Ok(step),
        Method::AdaptiveRk4 {
            initial_step,
            min_step,
            max_step,
            absolute,
            relative,
        } if positive(min_step)
            && positive(max_step)
            && (min_step..=max_step).contains(&initial_step)
            && absolute.into_iter().all(positive)
            && (0.0..=1.0).contains(&relative) =>
        {
            Ok(initial_step)
        }
        _ => Err(invalid("method")),
    }
}

fn positive(value: f64) -> bool {
    value.is_finite() && value > 0.0
}
