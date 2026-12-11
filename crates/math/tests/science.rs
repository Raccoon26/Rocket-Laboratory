use rocket_math::{
    Bounds, MathError, Matrix2, Matrix3, Quaternion, RigidTransform, Tolerance, Vector2, Vector3,
    checked_div, interpolate, statistics,
    units::{Dimension, Quantity, UNIT_CATALOG, Unit},
};
use std::f64::consts::{FRAC_1_SQRT_2, FRAC_PI_2};

fn tolerance() -> Tolerance {
    Tolerance::new(1e-12, 1e-12).unwrap()
}
fn v(x: f64, y: f64, z: f64) -> Vector3 {
    Vector3::new([x, y, z]).unwrap()
}
fn unit(name: &str) -> Unit {
    Unit::lookup(name).unwrap()
}

#[test]
fn scalar_comparison_is_checked_at_both_scales() {
    let tolerance = tolerance();
    assert!(tolerance.matches(0.0, 5e-13).unwrap());
    assert!(tolerance.matches(1e12, 1e12 + 0.5).unwrap());
    assert!(!tolerance.matches(f64::MAX, -f64::MAX).unwrap());
    assert_eq!(tolerance.matches(f64::NAN, 0.0), Err(MathError::NonFinite));
    assert_eq!(Tolerance::new(-1.0, 0.0), Err(MathError::InvalidTolerance));
}

#[test]
fn division_and_bounds_report_edges() {
    assert_eq!(checked_div(1.0, 0.0), Err(MathError::DivisionByZero));
    assert_eq!(checked_div(f64::MAX, 0.5), Err(MathError::Overflow));
    assert_eq!(
        checked_div(f64::from_bits(1), 2.0),
        Err(MathError::Underflow)
    );
    assert_eq!(
        Bounds::new(1.0, 1.0, true, false),
        Err(MathError::InvalidBounds)
    );
    assert_eq!(Bounds::closed(4.0, 2.0), Err(MathError::InvalidBounds));
    let bounds = Bounds::new(0.0, 1.0, true, false).unwrap();
    assert!(bounds.contains(0.0).unwrap());
    assert_eq!(bounds.require(1.0), Err(MathError::OutOfRange));
    assert_eq!(bounds.require(f64::INFINITY), Err(MathError::NonFinite));
}

#[test]
fn interpolation_preserves_limits_and_opposite_signs() {
    assert_eq!(interpolate(-f64::MAX, f64::MAX, 0.0), Ok(-f64::MAX));
    assert_eq!(interpolate(-f64::MAX, f64::MAX, 0.5), Ok(0.0));
    assert_eq!(interpolate(1.0, 2.0, 1.0), Ok(2.0));
    assert_eq!(interpolate(1.0, 2.0, 2.0), Err(MathError::OutOfRange));
    assert_eq!(
        v(0.0, 2.0, 4.0).lerp(v(2.0, 4.0, 6.0), 0.5),
        Ok(v(1.0, 3.0, 5.0))
    );
}

#[test]
fn vector_identities_and_checked_operations() {
    let a = v(1.0, 0.0, 0.0);
    let b = v(0.0, 1.0, 0.0);
    assert_eq!(a.dot(b), Ok(0.0));
    assert_eq!(a.cross(b), Ok(v(0.0, 0.0, 1.0)));
    assert_eq!(b.cross(a), Ok(v(0.0, 0.0, -1.0)));
    assert_eq!(a.checked_add(b).unwrap().checked_sub(a), Ok(b));
    assert_eq!(b.divided(0.0), Err(MathError::DivisionByZero));
    assert_eq!(v(f64::MAX, 0.0, 0.0).scaled(2.0), Err(MathError::Overflow));
    assert_eq!(Vector2::new([3.0, 4.0]).unwrap().norm(), Ok(5.0));
    assert_eq!(
        Vector3::new([0.0, f64::NAN, 1.0]),
        Err(MathError::NonFinite)
    );
}

#[test]
fn normalization_handles_extremes_and_zero() {
    let normal = v(FRAC_1_SQRT_2, FRAC_1_SQRT_2, 0.0);
    assert!(
        v(f64::MAX, f64::MAX, 0.0)
            .normalized()
            .unwrap()
            .approx_eq(normal, tolerance())
    );
    assert!(
        v(f64::from_bits(1), f64::from_bits(1), 0.0)
            .normalized()
            .unwrap()
            .approx_eq(normal, tolerance())
    );
    assert_eq!(v(f64::MAX, f64::MAX, 0.0).norm(), Err(MathError::Overflow));
    assert_eq!(
        Vector3::zero().normalized(),
        Err(MathError::DegenerateVector)
    );
}

#[test]
fn matrix_apply_transpose_and_inverse() {
    let a = Matrix2::new([[0.0, 2.0], [1.0, 3.0]]).unwrap();
    let inverse = a.inverse(tolerance()).unwrap();
    assert!(
        a.multiply(inverse)
            .unwrap()
            .approx_eq(Matrix2::identity(), tolerance())
    );
    assert!(
        inverse
            .multiply(a)
            .unwrap()
            .approx_eq(Matrix2::identity(), tolerance())
    );
    assert_eq!(
        a.apply(Vector2::new([1.0, 2.0]).unwrap())
            .unwrap()
            .components(),
        [4.0, 7.0]
    );
    assert_eq!(a.transpose().rows(), [[0.0, 1.0], [2.0, 3.0]]);
    let b = Matrix3::new([[2.0, 1.0, 0.0], [0.0, 3.0, 1.0], [1.0, 0.0, 2.0]]).unwrap();
    assert!(
        b.multiply(b.inverse(tolerance()).unwrap())
            .unwrap()
            .approx_eq(Matrix3::identity(), tolerance())
    );
}

#[test]
fn matrix_rejects_singular_and_ill_conditioned_inputs() {
    let singular = Matrix2::new([[1.0, 2.0], [2.0, 4.0]]).unwrap();
    assert_eq!(
        singular.inverse(tolerance()),
        Err(MathError::SingularMatrix)
    );
    let near_singular = Matrix2::new([[1.0, 0.0], [0.0, 1e-14]]).unwrap();
    let relative = Tolerance::new(0.0, 1e-12).unwrap();
    assert_eq!(
        near_singular.inverse(relative),
        Err(MathError::SingularMatrix)
    );
    assert!(near_singular.inverse(Tolerance::EXACT).is_ok());
}

#[test]
fn unit_quaternion_matches_the_right_handed_matrix_and_inverse() {
    let q = Quaternion::from_axis_angle(v(0.0, 0.0, 1.0), FRAC_PI_2).unwrap();
    assert!(
        q.rotate(v(1.0, 0.0, 0.0))
            .unwrap()
            .approx_eq(v(0.0, 1.0, 0.0), tolerance())
    );
    let expected = Matrix3::new([[0.0, -1.0, 0.0], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0]]).unwrap();
    assert!(q.as_matrix().unwrap().approx_eq(expected, tolerance()));
    assert!(
        q.compose(q.inverse())
            .unwrap()
            .approx_eq(Quaternion::IDENTITY, tolerance())
    );
    let opposite = Quaternion::normalized(q.components().map(|value| -value)).unwrap();
    assert!(q.approx_eq(opposite, tolerance()));
    assert_eq!(
        Quaternion::from_unit_components([2.0, 0.0, 0.0, 0.0], tolerance()),
        Err(MathError::InvalidRotation)
    );
}

#[test]
fn rigid_frame_roundtrip_distinguishes_points_and_directions() {
    let q = Quaternion::from_axis_angle(v(0.0, 0.0, 1.0), FRAC_PI_2).unwrap();
    let transform = RigidTransform {
        rotation: q,
        translation: v(10.0, -2.0, 0.0),
    };
    let point = v(3.0, 4.0, 5.0);
    let changed = transform.point(point).unwrap();
    assert!(changed.approx_eq(v(6.0, 1.0, 5.0), tolerance()));
    assert!(
        transform
            .inverse()
            .unwrap()
            .point(changed)
            .unwrap()
            .approx_eq(point, tolerance())
    );
    assert!(
        transform
            .direction(point)
            .unwrap()
            .approx_eq(v(-4.0, 3.0, 5.0), tolerance())
    );
}

#[test]
fn basic_statistics_match_known_population_values() {
    let data = statistics(&[1.0, 2.0, 3.0, 4.0]).unwrap();
    assert_eq!(
        (data.count, data.min, data.max, data.mean),
        (4, 1.0, 4.0, 2.5)
    );
    assert!(tolerance().matches(data.population_variance, 1.25).unwrap());
    assert_eq!(statistics(&[f64::MAX, f64::MAX]).unwrap().mean, f64::MAX);
    let cancelled = statistics(&[1e16, 1.0, -1e16]).unwrap();
    assert!(tolerance().matches(cancelled.mean, 1.0 / 3.0).unwrap());
    assert_eq!(statistics(&[f64::NAN]), Err(MathError::NonFinite));
    assert_eq!(statistics(&[]), Err(MathError::EmptySample));
    assert_eq!(statistics(&[-f64::MAX, f64::MAX]), Err(MathError::Overflow));
}

#[test]
fn catalog_roundtrips_every_display_unit() {
    for &display in UNIT_CATALOG {
        let canonical = UNIT_CATALOG
            .iter()
            .copied()
            .find(|&u| u.is_canonical() && u.compatible(display))
            .unwrap();
        let si = display.convert(12.0, canonical).unwrap();
        let restored = canonical.convert(si, display).unwrap();
        assert!(
            tolerance().matches(restored, 12.0).unwrap(),
            "{}",
            display.symbol()
        );
    }
}

#[test]
fn dimensional_operations_and_affine_temperatures() {
    let force = Quantity::from_unit(2.0, unit("kg"))
        .unwrap()
        .product(Quantity::from_unit(3.0, unit("m/s^2")).unwrap())
        .unwrap();
    assert_eq!(force.in_unit(unit("N")), Ok(6.0));
    assert_eq!(force.in_unit(unit("J")), Err(MathError::IncompatibleUnits));
    let minuend = Quantity::from_unit(20.0, unit("degC")).unwrap();
    let subtrahend = Quantity::from_unit(10.0, unit("degC")).unwrap();
    let difference = minuend.checked_sub(subtrahend).unwrap();
    assert_eq!(difference.in_unit(unit("K_delta")), Ok(10.0));
    assert_eq!(
        difference
            .checked_add(subtrahend)
            .unwrap()
            .in_unit(unit("degC")),
        Ok(20.0)
    );
    assert_eq!(
        minuend.checked_add(subtrahend),
        Err(MathError::IncompatibleUnits)
    );
    assert_eq!(
        unit("Hz").convert(1.0, unit("rad/s")),
        Err(MathError::IncompatibleUnits)
    );
    assert_eq!(Unit::lookup("unregistered"), Err(MathError::UnknownUnit));
    assert_eq!(
        Dimension::new([127, 0, 0, 0, 0, 0, 0]).product(unit("m").dimension()),
        Err(MathError::DimensionOverflow)
    );
}
