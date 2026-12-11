#[path = "../../../tests/fixtures/numerics_reference.rs"]
mod fixture;

use std::{hint::black_box, mem::size_of, time::Instant};

use fixture::{EXPONENTIAL_REFERENCE, adaptive, clock, exponential, fixed};
use rocket_numerics::{MAX_COMPONENTS, Problem, Report, Termination, observed_order};

fn bench(label: &str, problem: &Problem<'_, 1>, repeats: u32) -> f64 {
    for _ in 0..100 {
        black_box(rocket_numerics::solve(black_box(problem), exponential, &[]));
    }
    let start = Instant::now();
    for _ in 0..repeats {
        black_box(rocket_numerics::solve(black_box(problem), exponential, &[]));
    }
    let elapsed = start.elapsed().as_secs_f64();
    let report = rocket_numerics::solve(problem, exponential, &[]);
    assert_eq!(report.termination, Termination::EndReached);
    let error = (report.last.unwrap().state[0] - 2.0_f64.exp()).abs();
    println!(
        "{label}: runs={repeats} us/solve={:.3} error={error:.10e} accepted={} rejected={} rhs={}",
        elapsed * 1e6 / f64::from(repeats),
        report.work.accepted,
        report.work.rejected,
        report.work.derivative_evaluations,
    );
    error
}

fn main() {
    let time = clock(0.0, 0.0, 2.0, true);
    let mut coarse = fixed(&time, 2.0, [1.0], 0.125);
    coarse.validation_reference = Some(EXPONENTIAL_REFERENCE);
    let mut middle = fixed(&time, 2.0, [1.0], 0.0625);
    middle.validation_reference = Some(EXPONENTIAL_REFERENCE);
    let mut fine = fixed(&time, 2.0, [1.0], 0.03125);
    fine.validation_reference = Some(EXPONENTIAL_REFERENCE);
    let mut controlled = adaptive(&time, 2.0, [1.0], [1e-9], 1e-9);
    controlled.validation_reference = Some(EXPONENTIAL_REFERENCE);
    let repeats = 4_000;
    let coarse_error = bench("fixed h=1/8", &coarse, repeats);
    let middle_error = bench("fixed h=1/16", &middle, repeats);
    let fine_error = bench("fixed h=1/32", &fine, repeats);
    bench("adaptive abs=rel=1e-9", &controlled, repeats);
    println!(
        "orders: {:?}, {:?}",
        observed_order(0.125, 0.0625, coarse_error, middle_error).unwrap(),
        observed_order(0.0625, 0.03125, middle_error, fine_error).unwrap(),
    );
    println!(
        "report size: 1 component={} B; {MAX_COMPONENTS} components={} B",
        size_of::<Report<'_, 1>>(),
        size_of::<Report<'_, MAX_COMPONENTS>>(),
    );
}
