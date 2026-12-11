#[path = "../../../tests/fixtures/numerics_reference.rs"]
mod fixture;

use std::f64::consts::{E, TAU};

use fixture::{EXPONENTIAL_REFERENCE, adaptive, clock, exponential, fixed};
use rocket_math::Tolerance;
use rocket_numerics::*;

fn near(actual: f64, expected: f64, absolute: f64) {
    assert!(
        Tolerance::new(absolute, 0.0)
            .unwrap()
            .matches(actual, expected)
            .unwrap(),
        "actual={actual:.17e}, expected={expected:.17e}, tolerance={absolute}"
    );
}

#[test]
fn constant_linear_and_polynomial_match_independent_formulas() {
    let time = clock(0.0, 0.0, 1.0, true);
    for method in [
        fixed(&time, 1.0, [3.0, -1.0, 0.0], 0.1),
        adaptive(&time, 1.0, [3.0, -1.0, 0.0], [1e-12; 3], 1e-11),
    ] {
        let report = solve(
            &method,
            |t, _| Ok([0.0, 2.0, 3.0 * t * t - 2.0 * t + 1.0]),
            &[],
        );
        assert_eq!(report.termination, Termination::EndReached);
        let sample = report.last.unwrap();
        assert_eq!(sample.seconds, 1.0);
        assert_eq!(sample.state[0], 3.0);
        near(sample.state[1], 1.0, 2e-15);
        near(sample.state[2], 1.0, 3e-15);
        assert_eq!(
            report.scientific_time().unwrap().output_seq,
            time.output_seq
        );
        assert_eq!(report.scientific_time().unwrap().event_seq, time.event_seq);
    }
}

#[test]
fn fixed_step_exponential_growth_and_decay_show_fourth_order_convergence() {
    let time = clock(0.0, 0.0, 1.0, true);
    for sign in [1.0_f64, -1.0] {
        let exact = sign.exp();
        let mut differences = Vec::new();
        for count in [4, 8, 16, 32] {
            let step = 1.0 / f64::from(count);
            let report = solve(
                &fixed(&time, 1.0, [1.0], step),
                |_, y| Ok([sign * y[0]]),
                &[],
            );
            assert_eq!(report.termination, Termination::EndReached);
            assert_eq!(report.work.accepted, count);
            assert_eq!(report.work.derivative_evaluations, 4 * count);
            assert_eq!(report.last_error, None);
            assert_eq!(
                report.warnings[0],
                Some(Warning::FixedStepHasNoLocalEstimate)
            );
            differences.push((step, (report.last.unwrap().state[0] - exact).abs()));
        }
        for pair in differences.windows(2) {
            let (coarse_h, coarse_error) = pair[0];
            let (fine_h, fine_error) = pair[1];
            let ObservedOrder::Estimated(order) =
                observed_order(coarse_h, fine_h, coarse_error, fine_error).unwrap()
            else {
                panic!("nonzero error must be measurable");
            };
            assert!((3.65..4.25).contains(&order), "sign={sign}, order={order}");
        }
        assert!(differences[3].1 < 2.3e-8);
    }
}

#[test]
fn adaptive_tolerance_improves_error_and_counts_the_extra_evaluations() {
    let time = clock(0.0, 0.0, 2.0, true);
    let mut previous_error = f64::INFINITY;
    let mut previous_work = 0;
    for threshold in [1e-4, 1e-7, 1e-12] {
        let mut input = adaptive(&time, 2.0, [1.0], [threshold], threshold);
        input.validation_reference = Some(EXPONENTIAL_REFERENCE);
        let report = solve(&input, exponential, &[]);
        assert_eq!(report.termination, Termination::EndReached);
        assert_eq!(report.local_control, LocalControl::Satisfied);
        assert_eq!(
            report.work.attempts,
            report.work.accepted + report.work.rejected
        );
        assert_eq!(
            report.work.derivative_evaluations,
            11 * report.work.attempts
        );
        assert!(report.max_accepted_scaled_error.unwrap() <= 1.0);
        let error = (report.last.unwrap().state[0] - E * E).abs();
        assert!(error < previous_error && report.work.derivative_evaluations > previous_work);
        previous_error = error;
        previous_work = report.work.derivative_evaluations;
    }
    assert!(previous_error < 3e-9);
}

#[test]
fn oscillator_and_quadratic_invariant_match_analytic_reference() {
    let time = clock(0.0, 0.0, TAU, true);
    let mut problem = fixed(&time, TAU, [1.0, 0.0], 1.0 / 64.0);
    problem.validation_reference = Some("analytic/harmonic-v1");
    let report = solve(&problem, |_, y| Ok([y[1], -y[0]]), &[]);
    assert_eq!(report.termination, Termination::EndReached);
    let [x, v] = report.last.unwrap().state;
    near(x, TAU.cos(), 6e-8);
    near(v, -TAU.sin(), 6e-8);
    near(x * x + v * v, 1.0, 5e-9);
    assert_eq!(report.validation_reference, Some("analytic/harmonic-v1"));
}

#[test]
fn coupled_system_and_component_scales_agree_with_analysis() {
    let time = clock(0.0, 0.0, 1.0, true);
    let report = solve(
        &fixed(&time, 1.0, [0.0, 1.0], 1.0 / 64.0),
        |_, y| Ok([y[0] + y[1], -y[1]]),
        &[],
    );
    assert_eq!(report.termination, Termination::EndReached);
    let [x, y] = report.last.unwrap().state;
    near(x, (E - 1.0 / E) * 0.5, 8e-9);
    near(y, 1.0 / E, 3e-10);

    let problem = adaptive(&time, 1.0, [1e9, 1e-9], [1e-3, 1e-20], 1e-10);
    let report = solve(&problem, |_, y| Ok([y[0], -y[1]]), &[]);
    assert_eq!(report.termination, Termination::EndReached);
    assert!(
        scaled_reference_error(
            &report.last.unwrap().state,
            &[1e9 * E, 1e-9 / E],
            &[1e9, 1e-9],
        )
        .unwrap()
            < 1e-8
    );
    assert!(scaled_reference_error(&[0.0], &[0.0], &[0.0]).is_err());
    assert_eq!(
        observed_order(0.5, 0.25, 0.0, 0.0).unwrap(),
        ObservedOrder::Unresolved
    );
}

#[test]
fn same_pure_input_and_settings_reproduce_the_report() {
    let time = clock(0.0, 0.0, 1.0, true);
    let problem = adaptive(&time, 1.0, [1.0], [1e-11], 1e-10);
    let first = solve(&problem, exponential, &[]);
    let second = solve(&problem, exponential, &[]);
    assert_eq!(first.termination, Termination::EndReached);
    assert_eq!(first, second);
    assert_eq!(first.engine_version, ENGINE_VERSION);
    assert_eq!(first.method_id, "rk4-step-doubling");
}
