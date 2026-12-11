//! Browser ABI smoke fixture. The operation carries no physical meaning.

// SAFETY: This crate owns the exported ABI symbol.
#[unsafe(no_mangle)]
pub extern "C" fn foundation_probe(left: i32, right: i32) -> i32 {
    left.wrapping_add(right)
}

#[cfg(test)]
mod tests {
    use super::foundation_probe;

    #[test]
    fn adds_fixture_values() {
        assert_eq!(foundation_probe(19, 23), 42);
        assert_eq!(foundation_probe(-8, 3), -5);
    }

    #[test]
    fn has_the_same_overflow_semantics_in_debug_and_release() {
        assert_eq!(foundation_probe(i32::MAX, 1), i32::MIN);
    }
}

#[cfg(feature = "engine")]
mod engine;

#[cfg(feature = "engine")]
mod education;

#[cfg(feature = "engine")]
mod environment;
#[cfg(feature = "engine")]
mod inputs;

#[cfg(any(feature = "engine", feature = "simd"))]
mod kernel;
