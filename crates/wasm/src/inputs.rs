use crate::environment::{take_input, write_output};
use rocket_contracts::{ContractResult, ErrorCode, Fault};
use rocket_physics::inputs::{Command, INPUT_BYTES, INPUT_REPLY_BYTES, Snapshot};
use rocket_physics::{Fixture, Model, environment::MAX_ENVIRONMENT_INPUT_BYTES};

const _: () = assert!(INPUT_BYTES == MAX_ENVIRONMENT_INPUT_BYTES);

#[unsafe(no_mangle)]
pub extern "C" fn input_request(length: usize) -> *const u8 {
    let reply = take_input(length, "inputs.bytes", |bytes| {
        let command: Command = serde_json::from_slice(bytes)
            .map_err(|_| Fault::new(ErrorCode::InvalidPayload, "inputs"))?;
        command.execute()
    });
    write_output(
        |output| serde_json::to_writer(output, &reply),
        INPUT_REPLY_BYTES,
    )
}

pub(crate) fn model(length: usize, fixture: Fixture) -> ContractResult<Model> {
    take_input(length, "inputs.bytes", |bytes| {
        let snapshot: Snapshot = serde_json::from_slice(bytes)
            .map_err(|_| Fault::new(ErrorCode::InvalidPayload, "inputs"))?;
        snapshot.model(fixture)
    })
}
