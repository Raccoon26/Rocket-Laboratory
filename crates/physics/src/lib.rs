//! Independent classical educational models. All solver and wire values are CPU f64 SI.

pub mod environment;
mod equations;
mod fixtures;
pub mod inputs;
mod metadata;

pub use fixtures::{Fixture, education_clock, education_frame};
pub use metadata::{Input, METHODS, Measured, Metadata, ModelId};

use rocket_contracts::{
    ContractResult, ErrorCode, Fault, FrameDefinition, SimulationTime, TimeScale,
};
use rocket_math::units::{Dimension, Quantity, UnitKind};
use rocket_math::{MathResult, Quaternion, Tolerance, Vector3};
use rocket_numerics::{
    Control, EvaluationError, EvaluationResult, Method, Problem, Sample, Settings, State,
};

use equations::{Pair, Particle, Rotor, pack};

pub const COMPONENTS: usize = 12;
pub const MAX_SECONDS: f64 = 64.0;
pub(crate) const ROTOR_MAX_ANGULAR_SPEED: f64 = 32.0;
pub type ModelState = State<COMPONENTS>;

#[derive(Debug, Clone, Copy)]
pub struct Cartesian {
    pub position_m: [f64; 3],
    pub velocity_m_per_s: [f64; 3],
}

#[derive(Debug)]
pub struct Model {
    id: ModelId,
    frame_id: String,
    initial: ModelState,
    equations: Equations,
}

#[derive(Debug, Clone, Copy)]
enum Equations {
    Particle(Particle),
    Rotor(Rotor),
    Pair(Pair),
}

#[derive(Debug)]
pub struct ModelSnapshot {
    pub primary: rocket_contracts::ScienceState,
    pub companion: Option<rocket_contracts::ScienceState>,
}

impl Model {
    pub fn particle(
        frame: &FrameDefinition,
        body: Cartesian,
        mass: Measured<'_>,
        force: [Measured<'_>; 3],
        damping_time: Option<Measured<'_>>,
    ) -> ContractResult<Self> {
        let id = ModelId::Particle;
        let mass = input(id, Input::Mass, mass)?;
        let [x, y, z] = force;
        let force = math(
            Vector3::new([
                input(id, Input::Force, x)?,
                input(id, Input::Force, y)?,
                input(id, Input::Force, z)?,
            ]),
            "force",
        )?;
        let damping_rate = match damping_time {
            Some(value) => 1.0 / input(id, Input::DampingTime, value)?,
            None => 0.0,
        };
        let mut state = [0.0; COMPONENTS];
        pack(&mut state, 0, body);
        Self::new(
            id,
            frame,
            state,
            Equations::Particle(Particle {
                mass,
                force,
                damping_rate,
            }),
        )
    }

    pub fn free_rotor(
        frame: &FrameDefinition,
        inertia: [Quantity; 3],
        orientation: [f64; 4],
        angular_velocity_body_rad_per_s: [f64; 3],
    ) -> ContractResult<Self> {
        if inertia.iter().any(|q| {
            q.kind() != UnitKind::Linear || q.dimension() != Dimension::new([2, 1, 0, 0, 0, 0, 0])
        }) {
            return Err(Fault::new(ErrorCode::InvalidUnit, "inertia"));
        }
        let inertia = inertia.map(|q| q.si());
        if inertia.iter().any(|i| !(1e-5..=1e6).contains(i))
            || inertia
                .iter()
                .any(|i| *i > inertia.iter().sum::<f64>() - *i + 4.0 * f64::EPSILON * *i)
        {
            return Err(Fault::new(ErrorCode::InvalidRange, "inertia"));
        }
        let tolerance = Tolerance::new(1e-12, 0.0).expect("finite tolerance");
        let rotation = Quaternion::from_unit_components(orientation, tolerance)
            .map_err(|_| Fault::new(ErrorCode::InvalidRotation, "orientation"))?;
        let mut state = [0.0; COMPONENTS];
        state[..4].copy_from_slice(&rotation.components());
        state[4..7].copy_from_slice(&angular_velocity_body_rad_per_s);
        Self::new(
            ModelId::Rotor,
            frame,
            state,
            Equations::Rotor(Rotor { inertia }),
        )
    }

    pub fn mutual_gravity(
        frame: &FrameDefinition,
        bodies: [Cartesian; 2],
        masses: [Measured<'_>; 2],
        minimum_separation: Measured<'_>,
    ) -> ContractResult<Self> {
        Self::pair(ModelId::Gravity, frame, bodies, masses, minimum_separation)
    }

    pub fn bound_orbit(
        frame: &FrameDefinition,
        bodies: [Cartesian; 2],
        masses: [Measured<'_>; 2],
        minimum_separation: Measured<'_>,
    ) -> ContractResult<Self> {
        Self::pair(ModelId::Orbit, frame, bodies, masses, minimum_separation)
    }

    fn pair(
        id: ModelId,
        frame: &FrameDefinition,
        bodies: [Cartesian; 2],
        masses: [Measured<'_>; 2],
        separation: Measured<'_>,
    ) -> ContractResult<Self> {
        let pair = Pair {
            masses: [
                input(id, Input::Mass, masses[0])?,
                input(id, Input::Mass, masses[1])?,
            ],
            minimum: input(id, Input::Separation, separation)?,
        };
        let mut state = [0.0; COMPONENTS];
        pack(&mut state, 0, bodies[0]);
        pack(&mut state, 6, bodies[1]);
        Self::new(id, frame, state, Equations::Pair(pair))
    }

    fn new(
        id: ModelId,
        frame: &FrameDefinition,
        initial: ModelState,
        equations: Equations,
    ) -> ContractResult<Self> {
        frame.validate()?;
        // A base frame has no time-dependent relationship imposed by this API.
        if frame.reference_frame_id.is_some() {
            return Err(Fault::new(
                ErrorCode::InvalidFrame,
                "frame.referenceFrameId",
            ));
        }
        let model = Self {
            id,
            frame_id: frame.frame_id.clone(),
            initial,
            equations,
        };
        model
            .validate_sample(
                None,
                &Sample {
                    seconds: 0.0,
                    state: initial,
                },
            )
            .map_err(fault)?;
        Ok(model)
    }

    pub fn metadata(&self) -> Metadata {
        self.id.metadata()
    }

    pub const fn initial(&self) -> ModelState {
        self.initial
    }

    pub const fn component_count(&self) -> usize {
        match self.equations {
            Equations::Particle(_) | Equations::Rotor(_) => 7,
            Equations::Pair(_) => COMPONENTS,
        }
    }

    pub fn problem<'a>(
        &self,
        time: &'a SimulationTime,
        end_seconds: f64,
        settings: Settings<COMPONENTS>,
        reference: Option<&'a str>,
    ) -> ContractResult<Problem<'a, COMPONENTS>> {
        time.validate()?;
        let maximum_step = match self.equations {
            Equations::Rotor(_) => 0.1,
            Equations::Pair(_) => 0.125,
            Equations::Particle(particle) if particle.damping_rate > 0.0 => {
                0.25_f64.min(0.5 / particle.damping_rate)
            }
            Equations::Particle(_) => 0.25,
        };
        let step = match settings.method {
            Method::FixedRk4 { step } => step,
            Method::AdaptiveRk4 { max_step, .. } => max_step,
        };
        if !(0.0 < step && step <= maximum_step) {
            return Err(Fault::new(ErrorCode::InvalidRange, "method.step"));
        }
        if time.scale != TimeScale::Simulation
            || time.seconds < 0.0
            || !end_seconds.is_finite()
            || end_seconds < time.seconds
            || end_seconds > MAX_SECONDS
        {
            return Err(Fault::new(ErrorCode::TimeMismatch, "time"));
        }
        let mut end = time.clone();
        end.seconds = end_seconds;
        end.validate()?;
        Ok(Problem {
            time,
            end_seconds,
            initial: self.initial,
            settings,
            validation_reference: reference,
        })
    }

    pub fn derivative(&self, state: &ModelState) -> EvaluationResult<ModelState> {
        self.validate_state(state)?;
        match self.equations {
            Equations::Particle(model) => model.derivative(state),
            Equations::Rotor(model) => model.derivative(state),
            Equations::Pair(model) => model.derivative(state),
        }
        .map_err(domain)
    }

    fn validate_state(&self, state: &ModelState) -> EvaluationResult<()> {
        if state.iter().any(|x| !x.is_finite()) {
            return Err(domain(Fault::new(ErrorCode::InvalidPayload, "state")));
        }
        match self.equations {
            Equations::Particle(_) => {
                limit(&state[..3], 1e6, "position")?;
                limit(&state[3..6], 1e4, "velocity")?;
                limit(&state[6..7], 1e15, "work")?;
            }
            Equations::Rotor(_) => {
                limit(&state[4..7], ROTOR_MAX_ANGULAR_SPEED, "angularVelocity")?;
                let norm = state[..4].iter().copied().fold(0.0, f64::hypot);
                if !(0.5..=1.5).contains(&norm) {
                    return Err(domain(Fault::new(
                        ErrorCode::InvalidRotation,
                        "orientation",
                    )));
                }
            }
            Equations::Pair(pair) => {
                for i in [0, 6] {
                    limit(&state[i..i + 3], 1e6, "position")?;
                    limit(&state[i + 3..i + 6], 1e4, "velocity")?;
                }
                let distance = math(
                    pair.displacement(state).and_then(Vector3::norm),
                    "separation",
                )
                .map_err(domain)?;
                pair.check_separation(distance)?;
            }
        }
        if state[self.component_count()..].iter().any(|x| *x != 0.0) {
            return Err(domain(Fault::new(
                ErrorCode::InvalidPayload,
                "state.padding",
            )));
        }
        Ok(())
    }

    pub fn validate_sample(
        &self,
        previous: Option<&Sample<COMPONENTS>>,
        sample: &Sample<COMPONENTS>,
    ) -> EvaluationResult<()> {
        let state = &sample.state;
        self.validate_state(state)?;
        match self.equations {
            Equations::Rotor(_) => {
                let norm = state[..4].iter().copied().fold(0.0, f64::hypot);
                if (norm - 1.0).abs() > 1e-3 {
                    return Err(domain(Fault::new(
                        ErrorCode::InvalidRotation,
                        "orientation.drift",
                    )));
                }
            }
            Equations::Pair(pair) => {
                if let Some(prior) = previous {
                    pair.check_segment(&prior.state, state)?;
                }
                if self.id == ModelId::Orbit {
                    pair.orbit(state).map_err(domain)?;
                }
            }
            Equations::Particle(_) => {}
        }
        Ok(())
    }

    /// Converts an approved sample to science-v1 with its original frame and calculation time.
    /// The caller owns the output sequence and run ID.
    pub fn snapshot(
        &self,
        run_id: &str,
        time: &SimulationTime,
        sample: &Sample<COMPONENTS>,
        accepted: u32,
    ) -> ContractResult<ModelSnapshot> {
        self.validate_sample(None, sample).map_err(fault)?;
        self.wire_snapshot(run_id, time, sample, accepted)
    }
}

impl Control<COMPONENTS> for &Model {
    fn validate_sample(
        &mut self,
        previous: Option<&Sample<COMPONENTS>>,
        candidate: &Sample<COMPONENTS>,
    ) -> EvaluationResult<()> {
        Model::validate_sample(self, previous, candidate)
    }
}

fn input(id: ModelId, kind: Input, value: Measured<'_>) -> ContractResult<f64> {
    id.input(kind)
        .expect("model owns this input")
        .value_in_si(value.value, value.unit)
}

fn math<T>(value: MathResult<T>, field: &str) -> ContractResult<T> {
    value.map_err(|_| Fault::new(ErrorCode::NumericError, field))
}

pub fn fault(error: EvaluationError) -> Fault {
    match error {
        EvaluationError::Domain(fault) | EvaluationError::Singularity(fault) => fault,
    }
}

fn domain(fault: Fault) -> EvaluationError {
    EvaluationError::Domain(fault)
}

fn limit(values: &[f64], magnitude: f64, field: &str) -> EvaluationResult<()> {
    if values.iter().any(|v| v.abs() > magnitude) {
        Err(domain(Fault::new(ErrorCode::OutOfRange, field)))
    } else {
        Ok(())
    }
}
