use rocket_contracts::{ErrorCode, Verification};
use rocket_physics::{
    Fixture,
    environment::{AtmosphereRow, Sample, Weather},
    inputs::{Profile, Snapshot, Value, VirtualDetails},
};

fn snapshot(profile: Profile) -> Snapshot {
    let catalog = profile.catalog();
    Snapshot {
        version: 1,
        profile,
        model_id: catalog.model_id.into(),
        model_version: catalog.model_version,
        fields: catalog
            .fields
            .iter()
            .map(|field| Value {
                field_id: field.field_id.clone(),
                unit: field.unit.clone(),
                value: field.default_value,
            })
            .collect(),
        virtual_details: matches!(profile, Profile::VirtualVacuum | Profile::VirtualGas).then(
            || VirtualDetails {
                id: "virtual.lab".into(),
                name: "Lab".into(),
                description: String::new(),
                weather: Weather::Unspecified,
                rows: if profile == Profile::VirtualGas {
                    vec![gas(0.)]
                } else {
                    vec![]
                },
            },
        ),
    }
}

fn gas(height_m: f64) -> AtmosphereRow {
    AtmosphereRow {
        height_m,
        temperature_k: 250.,
        pressure_pa: 75_000.,
        density_kg_per_m3: 1.,
    }
}

#[test]
fn registered_defaults_match_all_six_existing_fixtures_and_pass_all_environment_profiles() {
    for profile in [
        Profile::ConstantForce,
        Profile::LinearDamping,
        Profile::FreeRotor,
        Profile::GravityPair,
        Profile::CircularOrbit,
        Profile::EllipticOrbit,
        Profile::GeometricAtmosphere,
        Profile::GeopotentialAtmosphere,
        Profile::Wgs84,
        Profile::Sphere,
        Profile::EarthSpin,
        Profile::VirtualVacuum,
        Profile::VirtualGas,
    ] {
        let catalog = profile.catalog();
        for field in catalog.fields.iter().chain(&catalog.row_fields) {
            field.validate().unwrap();
        }
        let inputs = snapshot(profile);
        let accepted = inputs.validate().unwrap();
        assert_eq!(accepted.verification, Verification::Limited);
        assert_eq!(accepted.warnings, ["LIMITED_SCOPE"]);
        if let Some(fixture) = profile.fixture() {
            let configured = inputs.model(fixture).unwrap();
            let original = fixture.model().unwrap();
            assert_eq!(configured.initial(), original.initial());
            assert_eq!(
                configured.derivative(&configured.initial()).unwrap(),
                original.derivative(&original.initial()).unwrap()
            );
        } else {
            assert!(inputs.query().is_ok());
        }
    }
}

#[test]
fn canonical_inputs_drive_the_existing_model_and_are_captured_by_value() {
    let mut input = snapshot(Profile::ConstantForce);
    input.fields[0].value = 4.;
    input.fields[1].value = 8.;
    let accepted = input.validate().unwrap();
    let model = accepted.snapshot.model(Fixture::ConstantForce).unwrap();
    input.fields[0].value = 2.;
    let rhs = model.derivative(&model.initial()).unwrap();
    assert_eq!(&rhs[3..6], &[2., -0.5, 0.]);
    assert_eq!(accepted.snapshot.fields[0].value, 4.);
    assert!(accepted.snapshot.model(Fixture::LinearDamping).is_err());
}

#[test]
fn canonical_registry_rejects_duplicate_missing_mismatched_and_nonfinite_values() {
    let base = snapshot(Profile::ConstantForce);
    type Case = (fn(&mut Snapshot), ErrorCode);
    let cases: [Case; 8] = [
        (
            |input: &mut Snapshot| input.fields.push(input.fields[0].clone()),
            ErrorCode::Duplicate,
        ),
        (
            |input: &mut Snapshot| {
                input.fields.pop();
            },
            ErrorCode::InvalidPayload,
        ),
        (
            |input: &mut Snapshot| input.fields[0].unit = "g".into(),
            ErrorCode::InvalidUnit,
        ),
        (
            |input: &mut Snapshot| input.fields[0].value = f64::NAN,
            ErrorCode::InvalidPayload,
        ),
        (
            |input: &mut Snapshot| input.fields[0].value = f64::INFINITY,
            ErrorCode::InvalidPayload,
        ),
        (
            |input: &mut Snapshot| input.model_version += 1,
            ErrorCode::UnsupportedVersion,
        ),
        (
            |input: &mut Snapshot| input.version += 1,
            ErrorCode::UnsupportedVersion,
        ),
        (
            |input: &mut Snapshot| input.model_id = "education.free-rotor".into(),
            ErrorCode::InvalidId,
        ),
    ];
    for (modify, expected) in cases {
        let mut input = base.clone();
        modify(&mut input);
        assert_eq!(input.validate().unwrap_err().code, expected);
    }
}

#[test]
fn open_model_boundary_and_closed_atmospheric_boundary_remain_distinct() {
    let mut orbit = snapshot(Profile::EllipticOrbit);
    let limit = orbit.profile.catalog().fields[0].range.max;
    assert!(!orbit.profile.catalog().fields[0].range.max_inclusive);
    orbit.fields[0].value = limit;
    assert_eq!(orbit.validate().unwrap_err().code, ErrorCode::OutOfRange);
    orbit.fields[0].value = 0.3;
    assert!(orbit.validate().is_ok());

    let mut atmosphere = snapshot(Profile::GeometricAtmosphere);
    atmosphere.fields[0].value = 80_000.;
    assert!(matches!(
        atmosphere.query().as_deref(),
        Ok(Sample::Atmosphere(_))
    ));
    atmosphere.fields[0].value = 80_001.;
    assert_eq!(atmosphere.query().unwrap_err().code, ErrorCode::OutOfRange);
}

#[test]
fn fictional_profile_links_compound_errors_to_the_specific_si_row() {
    let mut profile = snapshot(Profile::VirtualGas);
    profile
        .virtual_details
        .as_mut()
        .unwrap()
        .rows
        .push(gas(100.));
    assert!(profile.validate().is_ok());
    profile.virtual_details.as_mut().unwrap().rows[1].pressure_pa = 70_000.;
    let fault = profile.validate().unwrap_err();
    assert_eq!(fault.code, ErrorCode::InvalidPayload);
    assert_eq!(fault.field.as_deref(), Some("rows.1.idealGas"));
    profile.virtual_details.as_mut().unwrap().rows[1] = gas(0.);
    let fault = profile.validate().unwrap_err();
    assert_eq!(fault.code, ErrorCode::InvalidSequence);
    assert_eq!(fault.field.as_deref(), Some("rows.1.height"));

    let mut vacuum = snapshot(Profile::VirtualVacuum);
    vacuum.virtual_details.as_mut().unwrap().rows.push(gas(0.));
    assert!(vacuum.validate().is_err());
    vacuum.virtual_details.as_mut().unwrap().rows.clear();
    vacuum.virtual_details.as_mut().unwrap().weather = Weather::ClearIllustration;
    assert!(vacuum.validate().is_err());
}
