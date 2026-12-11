use rocket_contracts::{
    ContractResult, ErrorCode, ExtensionEntry, ExtensionValue, Fault, ModelExtension, Rotation,
    ScienceState, SimulationTime, StateUnits, TimeScale, VERSION, WireUint,
};
use rocket_math::{MathResult, Quaternion, Vector3};
use rocket_numerics::{EvaluationError, EvaluationResult, Sample};

use crate::{
    COMPONENTS, Cartesian, Equations, MAX_SECONDS, Model, ModelId, ModelSnapshot, ModelState,
    domain, math,
};

/// CODATA 2022 nominal SI value. Test masses and geometry are fictitious.
pub(crate) const G: f64 = 6.67430e-11;

#[derive(Debug, Clone, Copy)]
pub(crate) struct Particle {
    pub mass: f64,
    pub force: Vector3,
    pub damping_rate: f64,
}

impl Particle {
    pub fn derivative(&self, state: &ModelState) -> ContractResult<ModelState> {
        let (velocity, net) = self.motion(state)?;
        let acceleration = math(net.divided(self.mass), "acceleration")?;
        let mut next = [0.0; COMPONENTS];
        next[..3].copy_from_slice(&velocity.components());
        next[3..6].copy_from_slice(&acceleration.components());
        next[6] = math(net.dot(velocity), "power")?;
        Ok(next)
    }

    fn motion(&self, state: &ModelState) -> ContractResult<(Vector3, Vector3)> {
        let velocity = math(vector(state, 3), "velocity")?;
        let net = math(
            velocity
                .scaled(self.mass * self.damping_rate)
                .and_then(|drag| self.force.checked_sub(drag)),
            "force",
        )?;
        Ok((velocity, net))
    }

    fn entries(
        &self,
        state: &ModelState,
        initial: &ModelState,
    ) -> ContractResult<Vec<ExtensionEntry>> {
        let (velocity, net) = self.motion(state)?;
        let initial_velocity = math(vector(initial, 3), "velocity")?;
        let energy = kinetic(self.mass, velocity)?;
        let mut entries = vec![
            number("massKg", self.mass),
            number("kineticJ", energy),
            number("netWorkJ", state[6]),
            number(
                "workEnergyResidualJ",
                energy - kinetic(self.mass, initial_velocity)? - state[6],
            ),
        ];
        vector_entries(
            &mut entries,
            ["momentumX", "momentumY", "momentumZ"],
            math(velocity.scaled(self.mass), "momentum")?,
        );
        vector_entries(
            &mut entries,
            ["accelerationX", "accelerationY", "accelerationZ"],
            math(net.divided(self.mass), "acceleration")?,
        );
        Ok(entries)
    }
}

#[derive(Debug, Clone, Copy)]
pub(crate) struct Rotor {
    pub inertia: [f64; 3],
}

impl Rotor {
    fn momentum(&self, omega: Vector3) -> ContractResult<Vector3> {
        let w = omega.components();
        math(
            Vector3::new(std::array::from_fn(|i| self.inertia[i] * w[i])),
            "angularMomentum",
        )
    }

    pub fn derivative(&self, state: &ModelState) -> ContractResult<ModelState> {
        let omega = math(vector(state, 4), "angularVelocity")?;
        let [x, y, z] = omega.components();
        let [w, a, b, c] = [state[0], state[1], state[2], state[3]];
        let euler = math(self.momentum(omega)?.cross(omega), "angularAcceleration")?.components();
        let mut next = [0.0; COMPONENTS];
        next[..4].copy_from_slice(&[
            -(a * x + b * y + c * z) * 0.5,
            (w * x + b * z - c * y) * 0.5,
            (w * y + c * x - a * z) * 0.5,
            (w * z + a * y - b * x) * 0.5,
        ]);
        for i in 0..3 {
            next[4 + i] = euler[i] / self.inertia[i];
        }
        Ok(next)
    }

    fn output(&self, state: &ModelState) -> ContractResult<(Rotation, Vec<ExtensionEntry>)> {
        let raw = [state[0], state[1], state[2], state[3]];
        let q = Quaternion::normalized(raw)
            .map_err(|_| Fault::new(ErrorCode::InvalidRotation, "orientation"))?;
        let omega_body = math(vector(state, 4), "angularVelocity")?;
        let momentum_body = self.momentum(omega_body)?;
        let omega = math(q.rotate(omega_body), "angularVelocity")?;
        let momentum = math(q.rotate(momentum_body), "angularMomentum")?;
        let mut entries = vec![
            number(
                "rotationalKineticJ",
                math(omega_body.dot(momentum_body), "energy")? * 0.5,
            ),
            number(
                "rawQuaternionNormError",
                (raw.into_iter().fold(0.0, f64::hypot) - 1.0).abs(),
            ),
        ];
        vector_entries(
            &mut entries,
            ["angularMomentumX", "angularMomentumY", "angularMomentumZ"],
            momentum,
        );
        Ok((
            Rotation {
                orientation: q.components(),
                angular_velocity: Some(omega.components()),
            },
            entries,
        ))
    }
}

#[derive(Debug, Clone, Copy)]
pub(crate) struct Pair {
    pub masses: [f64; 2],
    pub minimum: f64,
}

impl Pair {
    fn mu(self) -> f64 {
        G * (self.masses[0] + self.masses[1])
    }

    pub fn displacement(self, state: &ModelState) -> MathResult<Vector3> {
        vector(state, 6)?.checked_sub(vector(state, 0)?)
    }

    pub fn check_separation(self, distance: f64) -> EvaluationResult<()> {
        if distance <= self.minimum {
            return Err(EvaluationError::Singularity(Fault::new(
                ErrorCode::OutOfRange,
                "separation",
            )));
        }
        Ok(())
    }

    pub fn check_segment(self, previous: &ModelState, state: &ModelState) -> EvaluationResult<()> {
        let evaluate = || -> MathResult<f64> {
            let start = self.displacement(previous)?;
            let delta = self.displacement(state)?.checked_sub(start)?;
            let length_squared = delta.dot(delta)?;
            let fraction = if length_squared > 0.0 {
                (-start.dot(delta)? / length_squared).clamp(0.0, 1.0)
            } else {
                0.0
            };
            start.checked_add(delta.scaled(fraction)?)?.norm()
        };
        self.check_separation(math(evaluate(), "separation").map_err(domain)?)
    }

    pub fn derivative(self, state: &ModelState) -> ContractResult<ModelState> {
        let displacement = math(self.displacement(state), "separation")?;
        let distance = math(displacement.norm(), "separation")?;
        let factor = G / (distance * distance * distance);
        let a = math(displacement.scaled(factor * self.masses[1]), "acceleration")?;
        let b = math(
            displacement.scaled(-factor * self.masses[0]),
            "acceleration",
        )?;
        let mut next = [0.0; COMPONENTS];
        next[..3].copy_from_slice(&state[3..6]);
        next[3..6].copy_from_slice(&a.components());
        next[6..9].copy_from_slice(&state[9..12]);
        next[9..12].copy_from_slice(&b.components());
        Ok(next)
    }

    pub fn orbit(self, state: &ModelState) -> ContractResult<[f64; 4]> {
        let values = || -> MathResult<[f64; 3]> {
            let r = self.displacement(state)?;
            let v = vector(state, 9)?.checked_sub(vector(state, 3)?)?;
            let radius = r.norm()?;
            let specific_energy = v.dot(v)? * 0.5 - self.mu() / radius;
            let h = r.cross(v)?;
            let eccentricity = v
                .cross(h)?
                .divided(self.mu())?
                .checked_sub(r.divided(radius)?)?
                .norm()?;
            Ok([specific_energy, eccentricity, h.norm()? * 0.5])
        };
        let [energy, e, area_rate] = math(values(), "orbit")?;
        if energy >= 0.0 || e > 0.8 {
            return Err(Fault::new(ErrorCode::OutOfRange, "orbit.bound"));
        }
        let a = -self.mu() / (2.0 * energy);
        let period = std::f64::consts::TAU * (a * a * a / self.mu()).sqrt();
        if !period.is_finite() || a * (1.0 - e) <= self.minimum {
            return Err(Fault::new(ErrorCode::OutOfRange, "orbit.periapsis"));
        }
        Ok([a, e, period, area_rate])
    }

    fn entries(self, state: &ModelState, id: ModelId) -> ContractResult<Vec<ExtensionEntry>> {
        let [m1, m2] = self.masses;
        let x1 = math(vector(state, 0), "position")?;
        let x2 = math(vector(state, 6), "position")?;
        let v1 = math(vector(state, 3), "velocity")?;
        let v2 = math(vector(state, 9), "velocity")?;
        let p1 = math(v1.scaled(m1), "momentum")?;
        let p2 = math(v2.scaled(m2), "momentum")?;
        let momentum = math(p1.checked_add(p2), "momentum")?;
        let angular = math(
            x1.cross(p1).and_then(|h1| h1.checked_add(x2.cross(p2)?)),
            "angularMomentum",
        )?;
        let distance = math(
            self.displacement(state).and_then(Vector3::norm),
            "separation",
        )?;
        let potential = -G * m1 * m2 / distance;
        let mut entries = vec![
            number("massKg", m1),
            number("totalMassKg", m1 + m2),
            number("energyJ", kinetic(m1, v1)? + kinetic(m2, v2)? + potential),
            number("potentialJ", potential),
            number("separationM", distance),
        ];
        vector_entries(
            &mut entries,
            ["momentumX", "momentumY", "momentumZ"],
            momentum,
        );
        vector_entries(
            &mut entries,
            ["angularMomentumX", "angularMomentumY", "angularMomentumZ"],
            angular,
        );
        if id == ModelId::Orbit {
            let [a, e, period, area_rate] = self.orbit(state)?;
            entries.extend([
                number("semiMajorM", a),
                number("eccentricity", e),
                number("periodS", period),
                number("arealRateM2PerS", area_rate),
            ]);
        }
        Ok(entries)
    }
}

pub(crate) fn vector(state: &ModelState, i: usize) -> MathResult<Vector3> {
    Vector3::new([state[i], state[i + 1], state[i + 2]])
}

pub(crate) fn pack(state: &mut ModelState, i: usize, body: Cartesian) {
    state[i..i + 3].copy_from_slice(&body.position_m);
    state[i + 3..i + 6].copy_from_slice(&body.velocity_m_per_s);
}

fn kinetic(mass: f64, velocity: Vector3) -> ContractResult<f64> {
    Ok(0.5 * mass * math(velocity.dot(velocity), "energy")?)
}

fn number(key: &str, number: f64) -> ExtensionEntry {
    ExtensionEntry {
        key: key.into(),
        value: ExtensionValue::Number(number),
    }
}

fn vector_entries(entries: &mut Vec<ExtensionEntry>, keys: [&str; 3], vector: Vector3) {
    entries.extend(
        keys.into_iter()
            .zip(vector.components())
            .map(|(key, value)| number(key, value)),
    );
}

impl Model {
    pub(crate) fn wire_snapshot(
        &self,
        run_id: &str,
        time: &SimulationTime,
        sample: &Sample<COMPONENTS>,
        accepted: u32,
    ) -> ContractResult<ModelSnapshot> {
        let mut time = time.clone();
        let seq = WireUint::new(u64::from(accepted)).expect("u32 fits wire counter");
        time.seconds = sample.seconds;
        time.output_seq = seq;
        if time.scale != TimeScale::Simulation || !(0.0..=MAX_SECONDS).contains(&time.seconds) {
            return Err(Fault::new(ErrorCode::TimeMismatch, "time"));
        }
        let state = &sample.state;
        let metadata = self.metadata();
        let body = |id: &str,
                    body: Cartesian,
                    rotation: Option<Rotation>,
                    mut entries: Vec<ExtensionEntry>| {
            entries.push(number("modelVersion", f64::from(metadata.version)));
            let angle = rotation.as_ref().map(|_| "rad".into());
            let angular_velocity = rotation
                .as_ref()
                .and_then(|r| r.angular_velocity.map(|_| "rad/s".into()));
            let science = ScienceState {
                version: VERSION,
                state_id: format!("{}-{}", id, accepted),
                body_id: Some(id.into()),
                run_id: run_id.into(),
                seq,
                time: time.clone(),
                frame_id: self.frame_id.clone(),
                position: body.position_m,
                velocity: body.velocity_m_per_s,
                rotation,
                units: StateUnits {
                    position: "m".into(),
                    velocity: "m/s".into(),
                    angle,
                    angular_velocity,
                },
                verification: metadata.verification.clone(),
                extensions: Some(vec![ModelExtension {
                    model_id: metadata.id.into(),
                    entries,
                }]),
                diagnostic: None,
            };
            science.validate()?;
            Ok(science)
        };
        let cartesian = |i| Cartesian {
            position_m: [state[i], state[i + 1], state[i + 2]],
            velocity_m_per_s: [state[i + 3], state[i + 4], state[i + 5]],
        };
        let result = match self.equations {
            Equations::Particle(model) => ModelSnapshot {
                primary: body(
                    "particle",
                    cartesian(0),
                    None,
                    model.entries(state, &self.initial)?,
                )?,
                companion: None,
            },
            Equations::Rotor(model) => {
                let (rotation, entries) = model.output(state)?;
                let centered = Cartesian {
                    position_m: [0.0; 3],
                    velocity_m_per_s: [0.0; 3],
                };
                ModelSnapshot {
                    primary: body("rotor", centered, Some(rotation), entries)?,
                    companion: None,
                }
            }
            Equations::Pair(pair) => ModelSnapshot {
                primary: body("body-a", cartesian(0), None, pair.entries(state, self.id)?)?,
                companion: Some(body(
                    "body-b",
                    cartesian(6),
                    None,
                    vec![number("massKg", pair.masses[1])],
                )?),
            },
        };
        Ok(result)
    }
}
