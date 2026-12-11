use std::cell::RefCell;

use rocket_contracts::{ContractResult, ErrorCode, Fault};
use rocket_physics::environment::{
    MAX_ENVIRONMENT_INPUT_BYTES, MAX_ENVIRONMENT_OUTPUT_BYTES, Request, Sample,
};

thread_local! {
    static INPUT: RefCell<[u8; MAX_ENVIRONMENT_INPUT_BYTES]> = const { RefCell::new([0; MAX_ENVIRONMENT_INPUT_BYTES]) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn environment_input_ptr() -> *mut u8 {
    INPUT.with_borrow_mut(|input| input.as_mut_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn environment_query(length: usize) -> *const u8 {
    let result = take_input(length, "environment.requestBytes", evaluate);
    write_output(
        |output| serde_json::to_writer(output, &result),
        MAX_ENVIRONMENT_OUTPUT_BYTES,
    )
}

pub(crate) fn take_input<T>(
    length: usize,
    field: &str,
    parse: impl FnOnce(&[u8]) -> ContractResult<T>,
) -> ContractResult<T> {
    INPUT.with_borrow_mut(|input| {
        let Some(data) = input.get_mut(..length) else {
            return Err(Fault::new(ErrorCode::LimitExceeded, field));
        };
        let result = parse(data);
        data.fill(0);
        result
    })
}

pub(crate) fn write_output(
    serialize: impl FnOnce(&mut Vec<u8>) -> serde_json::Result<()>,
    limit: usize,
) -> *const u8 {
    OUTPUT.with_borrow_mut(|output| {
        output.clear();
        if serialize(output).is_err() || output.len() > limit {
            output.clear();
            return std::ptr::null();
        }
        output.as_ptr()
    })
}

fn evaluate(bytes: &[u8]) -> ContractResult<Sample> {
    let request = serde_json::from_slice::<Request>(bytes)
        .map_err(|_| Fault::new(ErrorCode::InvalidPayload, "environment.request"))?;
    request.evaluate()
}

#[unsafe(no_mangle)]
pub extern "C" fn environment_output_len() -> usize {
    OUTPUT.with_borrow(Vec::len)
}

#[unsafe(no_mangle)]
pub extern "C" fn environment_reset() {
    INPUT.with_borrow_mut(|input| input.fill(0));
    OUTPUT.with_borrow_mut(|output| *output = Vec::new());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounded_abi_reports_invalid_data_and_clears_input_and_output() {
        let sample = br#"{"version":1,"body":{"kind":"layers"}}"#;
        INPUT.with_borrow_mut(|input| input[..sample.len()].copy_from_slice(sample));
        assert!(!environment_query(sample.len()).is_null());
        assert!(environment_output_len() <= MAX_ENVIRONMENT_OUTPUT_BYTES);
        OUTPUT.with_borrow(|data| {
            let json: serde_json::Value = serde_json::from_slice(data).unwrap();
            assert_eq!(json["Ok"]["kind"], "layers");
        });
        INPUT.with_borrow(|input| assert!(input[..sample.len()].iter().all(|byte| *byte == 0)));

        assert!(!environment_query(MAX_ENVIRONMENT_INPUT_BYTES + 1).is_null());
        OUTPUT.with_borrow(|data| {
            let json: serde_json::Value = serde_json::from_slice(data).unwrap();
            assert_eq!(json["Err"]["code"], "LIMIT_EXCEEDED");
        });
        assert_eq!(
            evaluate(br#"{"version":1,"body":{"kind":"atmosphere","altitude":null}}"#)
                .unwrap_err()
                .code,
            ErrorCode::InvalidPayload
        );
        environment_reset();
        assert_eq!(environment_output_len(), 0);
    }
}
