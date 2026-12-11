use rocket_contracts::{
    ContractResult, ErrorCode, Fault, InputField, Interval, VERSION, Verification,
};
use rocket_math::units::Unit;

use super::{Catalog, Profile, VirtualDetails};
use crate::environment::geography::{
    MAX_HEIGHT_M, MAX_LATITUDE_DEG, MAX_LONGITUDE_DEG, MAX_SPIN_SECONDS, MIN_HEIGHT_M,
};
use crate::environment::virtual_profile::{
    DENSITY_RANGE, GAS_CONSTANT_RANGE, GRAVITY_RANGE, HEIGHT_RANGE, PRESSURE_RANGE, RADIUS_RANGE,
    TEMPERATURE_RANGE,
};
use crate::environment::{
    self, ATMOSPHERE_MODEL, Altitude, AltitudeKind, EARTH_SPIN_EPOCH, ENVIRONMENT_VERSION,
    EarthShape, Geodetic, MAX_PROFILE_ROWS, Query, Request, VirtualAtmosphere, VirtualProfile,
};
use crate::fixtures::{
    ELLIPTIC_PERIAPSIS, GRAVITY_FLOOR, GRAVITY_MASS, LAB_DAMPING, LAB_FORCE, LAB_MASS,
    LAB_SEPARATION, LAB_SPIN, ORBIT_FLOOR,
};
use crate::{Fixture, Input, ModelId, ROTOR_MAX_ANGULAR_SPEED, education_clock};

fn registered(model: ModelId, input: Input, default_value: f64) -> InputField {
    let mut field = model.input(input).expect("the fixture owns this field");
    field.default_value = default_value;
    field
}

fn field(
    model_id: &str,
    name: &str,
    unit: &str,
    display_units: &[&str],
    default_value: f64,
    range: (f64, f64),
) -> InputField {
    InputField {
        version: VERSION,
        field_id: name.into(),
        label_key: format!("inputs.{name}"),
        unit: unit.into(),
        display_units: display_units.iter().map(|unit| (*unit).into()).collect(),
        dimension: Unit::lookup(unit)
            .expect("registered SI unit")
            .dimension()
            .exponents()
            .map(f64::from),
        default_value,
        range: Interval {
            min: range.0,
            max: range.1,
            min_inclusive: true,
            max_inclusive: true,
        },
        error_codes: vec![
            ErrorCode::InvalidPayload,
            ErrorCode::InvalidUnit,
            ErrorCode::OutOfRange,
        ],
        warning_codes: vec![],
        model_id: model_id.into(),
        verification: Verification::Limited,
    }
}

impl Profile {
    pub fn fixture(self) -> Option<Fixture> {
        Some(match self {
            Self::ConstantForce => Fixture::ConstantForce,
            Self::LinearDamping => Fixture::LinearDamping,
            Self::FreeRotor => Fixture::FreeRotor,
            Self::GravityPair => Fixture::GravityPair,
            Self::CircularOrbit => Fixture::CircularOrbit,
            Self::EllipticOrbit => Fixture::EllipticOrbit,
            _ => return None,
        })
    }

    pub(super) fn is_virtual(self) -> bool {
        matches!(self, Self::VirtualVacuum | Self::VirtualGas)
    }

    fn altitude(self) -> AltitudeKind {
        if self == Self::GeometricAtmosphere {
            AltitudeKind::Geometric
        } else {
            AltitudeKind::Geopotential
        }
    }

    fn surface(self) -> EarthShape {
        if self == Self::Wgs84 {
            EarthShape::Wgs84
        } else {
            EarthShape::Sphere
        }
    }

    pub fn catalog(self) -> Catalog {
        let part = ModelId::Particle;
        let rot = ModelId::Rotor;
        let gravity = ModelId::Gravity;
        let orbit = ModelId::Orbit;
        let mut rows = vec![];
        let (model_id, model_version, purpose, scope, fields) = match self {
            Self::ConstantForce | Self::LinearDamping => {
                let meta = part.metadata();
                let second = if self == Self::ConstantForce {
                    registered(part, Input::Force, LAB_FORCE)
                } else {
                    registered(part, Input::DampingTime, LAB_DAMPING)
                };
                (
                    meta.id,
                    meta.version as u16,
                    meta.purpose,
                    meta.domain,
                    vec![registered(part, Input::Mass, LAB_MASS), second],
                )
            }
            Self::FreeRotor => {
                let meta = rot.metadata();
                (
                    meta.id,
                    meta.version as u16,
                    meta.purpose,
                    meta.domain,
                    vec![field(
                        meta.id,
                        "spin-z",
                        "rad/s",
                        &["rad/s", "deg/s"],
                        LAB_SPIN,
                        (-ROTOR_MAX_ANGULAR_SPEED, ROTOR_MAX_ANGULAR_SPEED),
                    )],
                )
            }
            Self::GravityPair | Self::CircularOrbit | Self::EllipticOrbit => {
                let model = if self == Self::GravityPair {
                    gravity
                } else {
                    orbit
                };
                let meta = model.metadata();
                let mut floor = registered(
                    model,
                    Input::Separation,
                    if model == gravity {
                        GRAVITY_FLOOR
                    } else {
                        ORBIT_FLOOR
                    },
                );
                floor.range.max = if self == Self::EllipticOrbit {
                    ELLIPTIC_PERIAPSIS
                } else {
                    LAB_SEPARATION
                };
                floor.range.max_inclusive = false;
                let fields = if model == gravity {
                    vec![registered(gravity, Input::Mass, GRAVITY_MASS), floor]
                } else {
                    vec![floor]
                };
                (
                    meta.id,
                    meta.version as u16,
                    meta.purpose,
                    meta.domain,
                    fields,
                )
            }
            Self::GeometricAtmosphere | Self::GeopotentialAtmosphere => (
                ATMOSPHERE_MODEL.model_id,
                ATMOSPHERE_MODEL.model_version,
                "Standard atmosphere",
                ATMOSPHERE_MODEL.scope,
                vec![environment::altitude_input(self.altitude())],
            ),
            Self::Wgs84 | Self::Sphere => {
                let meta = self.surface().metadata();
                let lat = MAX_LATITUDE_DEG.to_radians();
                let lon = MAX_LONGITUDE_DEG.to_radians();
                (
                    meta.model_id,
                    meta.model_version,
                    "Static map coordinate reference",
                    meta.scope,
                    vec![
                        field(
                            meta.model_id,
                            "latitude",
                            "rad",
                            &["deg", "rad"],
                            0.0,
                            (-lat, lat),
                        ),
                        field(
                            meta.model_id,
                            "longitude",
                            "rad",
                            &["deg", "rad"],
                            0.0,
                            (-lon, lon),
                        ),
                        field(
                            meta.model_id,
                            "height",
                            "m",
                            &["m", "km"],
                            0.0,
                            (MIN_HEIGHT_M, MAX_HEIGHT_M),
                        ),
                    ],
                )
            }
            Self::EarthSpin => {
                let id = "environment.nominal-earth-spin";
                (
                    id,
                    1,
                    "Nominal Earth rotation in synthetic frames",
                    "Relative SI time from synthetic alignment",
                    vec![field(
                        id,
                        "spin-time",
                        "s",
                        &["s", "min", "h"],
                        0.0,
                        (0.0, MAX_SPIN_SECONDS),
                    )],
                )
            }
            Self::VirtualVacuum | Self::VirtualGas => {
                let id = "environment.virtual-profile";
                let mut fields = vec![
                    field(id, "radius", "m", &["m", "km"], 1000.0, RADIUS_RANGE),
                    field(
                        id,
                        "surface-gravity",
                        "m/s^2",
                        &["m/s^2"],
                        0.0,
                        GRAVITY_RANGE,
                    ),
                ];
                if self == Self::VirtualGas {
                    fields.push(field(
                        id,
                        "gas-constant",
                        "J/(kg*K)",
                        &["J/(kg*K)"],
                        300.0,
                        GAS_CONSTANT_RANGE,
                    ));
                    rows = vec![
                        field(id, "row-height", "m", &["m", "km"], 0.0, HEIGHT_RANGE),
                        field(
                            id,
                            "row-temperature",
                            "K",
                            &["K", "degC", "degF"],
                            250.0,
                            TEMPERATURE_RANGE,
                        ),
                        field(
                            id,
                            "row-pressure",
                            "Pa",
                            &["Pa", "kPa"],
                            75_000.0,
                            PRESSURE_RANGE,
                        ),
                        field(id, "row-density", "kg/m^3", &["kg/m^3"], 1.0, DENSITY_RANGE),
                    ];
                }
                (
                    id,
                    1,
                    "Fictional environment profile",
                    "Discrete fictional inputs and consistency checking",
                    fields,
                )
            }
        };
        Catalog {
            profile: self,
            model_id,
            model_version,
            purpose,
            scope,
            verification: Verification::Limited,
            executable: self.fixture().is_some(),
            fields,
            max_rows: if rows.is_empty() { 0 } else { MAX_PROFILE_ROWS },
            row_fields: rows,
        }
    }

    pub(super) fn environment(
        self,
        values: &[f64],
        details: Option<&VirtualDetails>,
    ) -> ContractResult<environment::Sample> {
        let body = match (self, values, details) {
            (Self::GeometricAtmosphere | Self::GeopotentialAtmosphere, [height], None) => {
                Query::Atmosphere {
                    altitude: Altitude {
                        basis: self.altitude(),
                        value: *height,
                        unit: "m".into(),
                    },
                }
            }
            (Self::Wgs84 | Self::Sphere, [lat, lon, height], None) => Query::GeodeticToCartesian {
                surface: self.surface(),
                coordinate: Geodetic {
                    latitude_deg: lat.to_degrees(),
                    longitude_deg: lon.to_degrees(),
                    height_m: *height,
                },
            },
            (Self::EarthSpin, [seconds], None) => {
                let mut time = education_clock();
                time.epoch_id = EARTH_SPIN_EPOCH.into();
                time.seconds = *seconds;
                time.valid_seconds.max = MAX_SPIN_SECONDS;
                Query::EarthSpin { time }
            }
            (Self::VirtualVacuum, [radius, gravity], Some(details)) if details.rows.is_empty() => {
                virtual_profile(*radius, *gravity, details, VirtualAtmosphere::Vacuum)
            }
            (Self::VirtualGas, [radius, gravity, constant], Some(details))
                if details.rows.len() <= MAX_PROFILE_ROWS =>
            {
                virtual_profile(
                    *radius,
                    *gravity,
                    details,
                    VirtualAtmosphere::IdealGas {
                        gas_constant_j_per_kg_k: *constant,
                        rows: details.rows.clone(),
                    },
                )
            }
            _ => return Err(Fault::new(ErrorCode::InvalidPayload, "virtualDetails")),
        };
        match body {
            Query::ValidateVirtual { profile } => profile
                .validate_fields(true)
                .map(environment::Sample::ValidateVirtual),
            body => Request {
                version: ENVIRONMENT_VERSION,
                body,
            }
            .evaluate(),
        }
    }
}

fn virtual_profile(
    radius_m: f64,
    surface_gravity_m_per_s2: f64,
    details: &VirtualDetails,
    atmosphere: VirtualAtmosphere,
) -> Query {
    Query::ValidateVirtual {
        profile: VirtualProfile {
            version: 1,
            id: details.id.clone(),
            name: details.name.clone(),
            description: details.description.clone(),
            radius_m,
            surface_gravity_m_per_s2,
            weather: details.weather,
            atmosphere,
        },
    }
}
