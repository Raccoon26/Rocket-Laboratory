use std::cell::RefCell;

const MAX_ROWS: u32 = 65_536;
thread_local! {
    // x, y, then output. Views are borrowed by the host until reserve or release.
    static DATA: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn kernel_reserve(rows: u32) -> *mut f64 {
    if !(1..=MAX_ROWS).contains(&rows) {
        return std::ptr::null_mut();
    }
    DATA.with_borrow_mut(|data| {
        data.resize(rows as usize * 3, 0.0);
        data.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn kernel_release() {
    DATA.with_borrow_mut(|data| *data = Vec::new());
}

#[unsafe(no_mangle)]
pub extern "C" fn kernel_norms(rows: u32) -> u32 {
    let n = rows as usize;
    DATA.with_borrow_mut(|data| {
        if !(1..=MAX_ROWS).contains(&rows) || data.len() != n * 3 {
            return 0;
        }
        let (x, rest) = data.split_at_mut(n);
        let (y, out) = rest.split_at_mut(n);
        if x.iter()
            .chain(y.iter())
            .any(|v| !v.is_finite() || v.abs() > 1e150)
        {
            return 0;
        }
        norms(x, y, out);
        1
    })
}

#[cfg(not(all(target_arch = "wasm32", feature = "simd")))]
fn norms(x: &[f64], y: &[f64], out: &mut [f64]) {
    for ((&a, &b), result) in x.iter().zip(y).zip(out) {
        *result = a * a + b * b;
    }
}

#[cfg(all(target_arch = "wasm32", feature = "simd"))]
fn norms(x: &[f64], y: &[f64], out: &mut [f64]) {
    use core::arch::wasm32::*;
    let (xp, tail_x) = x.as_chunks::<2>();
    let (yp, tail_y) = y.as_chunks::<2>();
    let (op, tail_out) = out.as_chunks_mut::<2>();
    for ((a, b), c) in xp.iter().zip(yp).zip(op) {
        // SAFETY: These are live slices of two f64 values. The SIMD module is
        // validated by the host before instantiation. These accesses allow unaligned data.
        unsafe {
            let av = v128_load(a.as_ptr().cast());
            let bv = v128_load(b.as_ptr().cast());
            v128_store(
                c.as_mut_ptr().cast(),
                f64x2_add(f64x2_mul(av, av), f64x2_mul(bv, bv)),
            );
        }
    }
    if let ([a], [b], [c]) = (tail_x, tail_y, tail_out) {
        *c = a * a + b * b;
    }
}
