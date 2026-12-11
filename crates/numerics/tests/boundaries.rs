#[path = "../../../tests/fixtures/numerics_reference.rs"]
mod fixture;

use fixture::{EXPONENTIAL_REFERENCE, adaptive, clock, exponential, fixed};
use rocket_contracts::{ErrorCode, Fault};
use rocket_math::Bounds;
use rocket_numerics::*;

fn failure<'a>(report: &'a Report<'_, 1>, kind: FailureKind) -> &'a Failure {
    let Termination::Failed(error) = &report.termination else {
        panic!("expected {kind:?}, got {:?}", report.termination);
    };
    assert_eq!(error.kind, kind);
    error
}

#[test]
fn invalid_initial_payload_cannot_be_committed() {
    let time = clock(0.0, 0.0, 1.0, true);
    for initial in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
        let report = solve(
            &fixed(&time, 1.0, [initial], 0.5),
            |_, _| panic!("invalid input reached RHS"),
            &[],
        );
        assert_eq!(
            failure(&report, FailureKind::InvalidInitialState)
                .fault
                .code,
            ErrorCode::InvalidPayload
        );
        assert!(report.last.is_none() && report.scientific_time().is_none());
        assert_eq!(report.work, Work::default());
    }
}

#[test]
fn dimensional_and_configuration_limits_are_validated_before_callbacks() {
    let time = clock(0.0, 0.0, 1.0, true);
    for step in [0.0, -1.0, f64::INFINITY] {
        let report = solve(&fixed(&time, 1.0, [1.0], step), exponential, &[]);
        failure(&report, FailureKind::InvalidConfiguration);
    }
    let bad_tolerance = adaptive(&time, 1.0, [1.0], [0.0], 1e-8);
    failure(
        &solve(&bad_tolerance, exponential, &[]),
        FailureKind::InvalidConfiguration,
    );
    let empty = solve(&fixed(&time, 1.0, [], 0.5), |_, _| Ok([]), &[]);
    assert!(matches!(
        empty.termination,
        Termination::Failed(Failure {
            kind: FailureKind::InvalidConfiguration,
            ..
        })
    ));
    let sized = solve(
        &fixed(&time, 1.0, [0.0; MAX_COMPONENTS + 1], 0.5),
        |_, _| panic!("size limit"),
        &[],
    );
    assert!(matches!(
        sized.termination,
        Termination::Failed(Failure {
            kind: FailureKind::InvalidConfiguration,
            ..
        })
    ));
}

#[test]
fn shared_time_contract_clips_upper_boundary_and_does_not_advance_on_empty_interval() {
    let time = clock(0.0, 0.0, 1.0, false);
    for invalid_end in [1.0, 1.1] {
        failure(
            &solve(&fixed(&time, invalid_end, [1.0], 0.5), exponential, &[]),
            FailureKind::TimeOutsideDomain,
        );
    }
    for invalid_end in [-0.5, f64::INFINITY, f64::NAN] {
        failure(
            &solve(&fixed(&time, invalid_end, [1.0], 0.5), exponential, &[]),
            FailureKind::InvalidTime,
        );
    }
    let mut bad_clock = time.clone();
    bad_clock.version = 2.0;
    let bad = solve(&fixed(&bad_clock, 0.5, [1.0], 0.5), exponential, &[]);
    assert_eq!(
        failure(&bad, FailureKind::InvalidTime).fault.code,
        ErrorCode::UnsupportedVersion
    );
    let report = solve(
        &fixed(&time, 0.0, [1.0], 0.5),
        |_, _| panic!("no RHS on zero interval"),
        &[],
    );
    assert_eq!(report.termination, Termination::EndReached);
    assert_eq!(report.work, Work::default());
    assert_eq!(report.last.unwrap().seconds, 0.0);
}

#[test]
fn time_stalls_and_span_overflow_are_distinct() {
    let t = 1e16_f64;
    let adjacent = t.next_up();
    let time = clock(t, t, adjacent, true);
    let report = solve(
        &fixed(&time, adjacent, [1.0], 8.0),
        |_, _| panic!("midpoint unrepresentable"),
        &[],
    );
    failure(&report, FailureKind::TimeStalled);
    assert_eq!(report.last.unwrap().seconds, t);
    let time = clock(-f64::MAX, -f64::MAX, f64::MAX, true);
    let report = solve(&fixed(&time, f64::MAX, [1.0], 1.0), exponential, &[]);
    assert_eq!(
        failure(&report, FailureKind::ArithmeticOverflow)
            .fault
            .field
            .as_deref(),
        Some("time.span")
    );
}

#[test]
fn nonfinite_derivative_overflow_and_explicit_singularity_preserve_the_last_point() {
    let time = clock(0.0, 0.0, 1.0, true);
    let input = fixed(&time, 1.0, [1.0], 0.5);
    let report = solve(&input, |_, _| Ok([f64::INFINITY]), &[]);
    failure(&report, FailureKind::NonFiniteDerivative);
    assert_eq!(report.work.derivative_evaluations, 1);

    let report = solve(
        &fixed(&time, 1.0, [f64::MAX], 0.5),
        |_, _| Ok([f64::MAX]),
        &[],
    );
    failure(&report, FailureKind::ArithmeticOverflow);
    assert_eq!(report.last.unwrap().seconds, 0.0);

    let report = solve(
        &input,
        |t, _| {
            if t == 0.5 {
                Err(EvaluationError::Singularity(Fault::new(
                    ErrorCode::NumericError,
                    "analytic.pole",
                )))
            } else {
                Ok([1.0 / (t - 0.5)])
            }
        },
        &[],
    );
    assert_eq!(
        failure(&report, FailureKind::Singularity)
            .fault
            .field
            .as_deref(),
        Some("analytic.pole")
    );
    assert_eq!(report.last.unwrap().seconds, 0.0);
}

#[test]
fn domain_divergence_guard_and_attempt_or_rhs_work_limits_are_distinct() {
    let time = clock(0.0, 0.0, 1.0, true);
    let mut problem = fixed(&time, 1.0, [0.0], 0.25);
    problem.settings.state_bounds = Some([Bounds::closed(-1.0, 0.3).unwrap()]);
    let report = solve(&problem, |_, _| Ok([1.0]), &[]);
    failure(&report, FailureKind::StateOutsideDomain);
    assert_eq!(report.last.unwrap().seconds, 0.25);

    problem.settings.state_bounds = None;
    problem.settings.limits.attempts = 1;
    let report = solve(&problem, |_, _| Ok([1.0]), &[]);
    failure(&report, FailureKind::AttemptLimit);
    assert_eq!(report.work.attempts, 1);
    assert_eq!(report.last.unwrap().seconds, 0.25);

    problem.settings.limits.derivative_evaluations = 2;
    let report = solve(&problem, |_, _| Ok([1.0]), &[]);
    failure(&report, FailureKind::DerivativeLimit);
    assert_eq!(report.work.derivative_evaluations, 2);
    assert_eq!(report.last.unwrap().seconds, 0.0);
}

#[test]
fn adaptive_floor_exposes_rejection_and_preserves_the_error_estimate() {
    let time = clock(0.0, 0.0, 1.0, true);
    let mut problem = adaptive(&time, 1.0, [1.0], [1e-16], 0.0);
    problem.validation_reference = Some(EXPONENTIAL_REFERENCE);
    problem.settings.method = Method::AdaptiveRk4 {
        min_step: 0.5,
        max_step: 0.5,
        initial_step: 0.5,
        absolute: [1e-16],
        relative: 0.0,
    };
    let report = solve(&problem, exponential, &[]);
    failure(&report, FailureKind::ToleranceNotMet);
    assert_eq!(report.local_control, LocalControl::ToleranceNotMet);
    assert!(report.last_error.unwrap().max_scaled > 1.0);
    assert_eq!(report.work.rejected, 1);
    assert_eq!(report.work.accepted, 0);
    assert_eq!(report.last.unwrap().seconds, 0.0);
}

#[test]
fn progress_hook_can_cancel_without_committing_another_attempt() {
    #[derive(Default)]
    struct OnePoint(Option<f64>);
    impl Control<1> for OnePoint {
        fn cancelled(&mut self) -> bool {
            self.0.is_some()
        }
        fn accepted(&mut self, point: &Sample<1>, work: Work) {
            assert_eq!(work.accepted, 1);
            self.0 = Some(point.seconds);
        }
    }
    let time = clock(0.0, 0.0, 1.0, true);
    let mut control = OnePoint::default();
    let report = solve_with_control(
        &fixed(&time, 1.0, [1.0], 0.25),
        exponential,
        &[],
        &mut control,
    );
    assert_eq!(report.termination, Termination::Cancelled);
    assert_eq!(report.local_control, LocalControl::Interrupted);
    assert_eq!(report.last.unwrap().seconds, control.0.unwrap());
    assert_eq!(report.work.attempts, 1);
}

#[test]
fn cancellation_during_a_trial_is_polled_before_the_next_rhs() {
    struct BeforeSecond(u8);
    impl Control<1> for BeforeSecond {
        fn cancelled(&mut self) -> bool {
            self.0 += 1;
            self.0 == 4
        }
    }
    let time = clock(0.0, 0.0, 1.0, true);
    let report = solve_with_control(
        &fixed(&time, 1.0, [1.0], 0.25),
        exponential,
        &[],
        &mut BeforeSecond(0),
    );
    assert_eq!(report.termination, Termination::Cancelled);
    assert_eq!(report.work.derivative_evaluations, 1);
    assert_eq!(report.last.unwrap().seconds, 0.0);
    struct Flag<'a>(&'a std::cell::Cell<bool>);
    impl Control<1> for Flag<'_> {
        fn cancelled(&mut self) -> bool {
            self.0.get()
        }
    }
    let flag = std::cell::Cell::new(false);
    let mut calls = 0;
    let report = solve_with_control(
        &fixed(&time, 1.0, [1.0], 1.0),
        |_, y| {
            calls += 1;
            if calls == 4 {
                flag.set(true);
            }
            Ok(*y)
        },
        &[],
        &mut Flag(&flag),
    );
    assert_eq!(report.termination, Termination::Cancelled);
    assert_eq!(report.work.accepted, 0);
    assert_eq!(report.work.derivative_evaluations, 4);
}

#[test]
fn earliest_event_and_stable_tie_are_localized_on_linear_reference() {
    let time = clock(0.0, 0.0, 1.0, true);
    let problem = fixed(&time, 1.0, [0.0], 1.0);
    let conditions = [
        Event {
            id: 10,
            direction: Crossing::Rising,
            evaluate: &|_, y| Ok(y[0] - 0.8),
        },
        Event {
            id: 20,
            direction: Crossing::Falling,
            evaluate: &|_, y| Ok(y[0] - 0.1),
        },
        Event {
            id: 30,
            direction: Crossing::Rising,
            evaluate: &|_, y| Ok(y[0] - 0.3),
        },
        Event {
            id: 31,
            direction: Crossing::Either,
            evaluate: &|t, _| Ok(t - 0.3),
        },
    ];
    let run = || solve(&problem, |_, _| Ok([1.0]), &conditions);
    let report = run();
    assert_eq!(report, run());
    assert_eq!(report.termination, Termination::Event { id: 30 });
    assert_eq!(report.warnings[1], Some(Warning::EventStateInterpolated));
    let point = report.last.unwrap();
    assert!((point.seconds - 0.3).abs() <= problem.settings.event.time_tolerance);
    assert!((point.state[0] - 0.3).abs() <= problem.settings.event.time_tolerance);
}

#[test]
fn initial_and_final_boundaries_have_deterministic_event_precedence() {
    let time = clock(0.0, 0.0, 1.0, true);
    let input = fixed(&time, 1.0, [0.0], 0.5);
    for direction in [Crossing::Either, Crossing::Rising] {
        let events = [Event {
            id: 1,
            direction,
            evaluate: &|t, _| Ok(t),
        }];
        let report = solve(&input, exponential, &events);
        assert_eq!(report.termination, Termination::Event { id: 1 });
        assert_eq!(report.last.unwrap().seconds, 0.0);
        assert_eq!(report.work.accepted, 0);
    }
    let events = [Event {
        id: 2,
        direction: Crossing::Rising,
        evaluate: &|t, _| Ok(t - 1.0),
    }];
    let report = solve(&input, exponential, &events);
    assert_eq!(report.termination, Termination::Event { id: 2 });
    assert_eq!(report.last.unwrap().seconds, 1.0);
    assert_eq!(report.warnings[1], None);
}

#[test]
fn event_errors_resolution_and_evaluation_budgets_are_reported() {
    let time = clock(0.0, 0.0, 1.0, true);
    let mut input = fixed(&time, 1.0, [0.0], 1.0);
    let events = [Event {
        id: 1,
        direction: Crossing::Either,
        evaluate: &|t, _| Ok(t - 0.3),
    }];
    input.settings.limits.event_evaluations = 2;
    let report = solve(&input, exponential, &events);
    failure(&report, FailureKind::EventLimit);
    assert_eq!(report.last.unwrap().seconds, 0.0);
    assert_eq!(report.work.event_evaluations, 2);

    input.settings.limits.event_evaluations = 500;
    input.settings.event.max_iterations = 1;
    let report = solve(&input, exponential, &events);
    failure(&report, FailureKind::EventResolution);
    assert_eq!(report.last.unwrap().seconds, 0.0);

    let invalid = [Event {
        id: 2,
        direction: Crossing::Either,
        evaluate: &|_, _| Ok(f64::NAN),
    }];
    failure(
        &solve(&input, exponential, &invalid),
        FailureKind::NonFiniteEvent,
    );
}

#[test]
fn event_configuration_is_bounded_and_rejects_duplicate_ids() {
    let time = clock(0.0, 0.0, 1.0, true);
    let input = fixed(&time, 1.0, [0.0], 1.0);
    let duplicates = [0, 0].map(|id| Event {
        id,
        direction: Crossing::Either,
        evaluate: &|_, _| Ok(1.0),
    });
    failure(
        &solve(&input, exponential, &duplicates),
        FailureKind::InvalidConfiguration,
    );
    let too_many: [Event<'_, 1>; MAX_EVENTS + 1] = std::array::from_fn(|i| Event {
        id: i as u32,
        direction: Crossing::Either,
        evaluate: &|_, _| Ok(1.0),
    });
    failure(
        &solve(&input, exponential, &too_many),
        FailureKind::InvalidConfiguration,
    );
}
