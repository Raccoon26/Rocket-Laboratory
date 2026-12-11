import type { Catalog, ExperimentProfile } from "./inputs";

// Display metadata captured from the CPU Worker catalog. Browser tests check every entry for parity.
export const experimentCatalog: Readonly<Record<ExperimentProfile, Catalog>> = {
  "constant-force": {
    ...{"profile":"constant-force","modelId":"education.particle","modelVersion":1,"verification":"LIMITED","purpose":"Work and momentum of a point mass","scope":"Nonrelativistic ideal motion in fixed Cartesian axes for at most 64 s","executable":true,"rowFields":[],"maxRows":0},
    fields: [
      {"version":1,"fieldId":"education.particle.mass","labelKey":"education.particle.mass","unit":"kg","displayUnits":["kg","g"],"dimension":[0,1,0,0,0,0,0],"defaultValue":2,"range":{"min":0.000001,"max":1000000,"minInclusive":true,"maxInclusive":true},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.particle","verification":"LIMITED"},
      {"version":1,"fieldId":"education.particle.force","labelKey":"education.particle.force","unit":"N","displayUnits":["N"],"dimension":[1,1,-2,0,0,0,0],"defaultValue":6,"range":{"min":-1000000,"max":1000000,"minInclusive":true,"maxInclusive":true},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.particle","verification":"LIMITED"}
    ],
  },
  "linear-damping": {
    ...{"profile":"linear-damping","modelId":"education.particle","modelVersion":1,"verification":"LIMITED","purpose":"Work and momentum of a point mass","scope":"Nonrelativistic ideal motion in fixed Cartesian axes for at most 64 s","executable":true,"rowFields":[],"maxRows":0},
    fields: [
      {"version":1,"fieldId":"education.particle.mass","labelKey":"education.particle.mass","unit":"kg","displayUnits":["kg","g"],"dimension":[0,1,0,0,0,0,0],"defaultValue":2,"range":{"min":0.000001,"max":1000000,"minInclusive":true,"maxInclusive":true},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.particle","verification":"LIMITED"},
      {"version":1,"fieldId":"education.particle.damping-time","labelKey":"education.particle.damping-time","unit":"s","displayUnits":["s","ms"],"dimension":[0,0,1,0,0,0,0],"defaultValue":1,"range":{"min":0.05,"max":64,"minInclusive":true,"maxInclusive":true},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.particle","verification":"LIMITED"}
    ],
  },
  "free-rotor": {
    ...{"profile":"free-rotor","modelId":"education.free-rotor","modelVersion":1,"verification":"LIMITED","purpose":"Torque-free rotation about the center of mass","scope":"Principal-frame angular velocity, active scalar-first quaternion, at most 64 s","executable":true,"rowFields":[],"maxRows":0},
    fields: [
      {"version":1,"fieldId":"spin-z","labelKey":"inputs.spin-z","unit":"rad/s","displayUnits":["rad/s","deg/s"],"dimension":[0,0,-1,0,0,0,0],"defaultValue":1,"range":{"min":-32,"max":32,"minInclusive":true,"maxInclusive":true},"errorCodes":["INVALID_PAYLOAD","INVALID_UNIT","OUT_OF_RANGE"],"warningCodes":[],"modelId":"education.free-rotor","verification":"LIMITED"}
    ],
  },
  "gravity-pair": {
    ...{"profile":"gravity-pair","modelId":"education.two-body-gravity","modelVersion":1,"verification":"LIMITED","purpose":"Mutual attraction and energy of two masses","scope":"Separated centers in inertial axes for at most 64 s","executable":true,"rowFields":[],"maxRows":0},
    fields: [
      {"version":1,"fieldId":"education.two-body-gravity.mass","labelKey":"education.two-body-gravity.mass","unit":"kg","displayUnits":["kg"],"dimension":[0,1,0,0,0,0,0],"defaultValue":7491422321.44195,"range":{"min":1,"max":1000000000000000,"minInclusive":true,"maxInclusive":true},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.two-body-gravity","verification":"LIMITED"},
      {"version":1,"fieldId":"education.two-body-gravity.min-separation","labelKey":"education.two-body-gravity.min-separation","unit":"m","displayUnits":["m","cm"],"dimension":[1,0,0,0,0,0,0],"defaultValue":0.25,"range":{"min":0.01,"max":1,"minInclusive":true,"maxInclusive":false},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.two-body-gravity","verification":"LIMITED"}
    ],
  },
  "circular-orbit": {
    ...{"profile":"circular-orbit","modelId":"education.kepler-orbit","modelVersion":1,"verification":"LIMITED","purpose":"Bound circular and elliptic two-body motion","scope":"Negative relative energy, eccentricity <= 0.8, periapsis outside separation floor, at most 64 s","executable":true,"rowFields":[],"maxRows":0},
    fields: [
      {"version":1,"fieldId":"education.kepler-orbit.min-separation","labelKey":"education.kepler-orbit.min-separation","unit":"m","displayUnits":["m","cm"],"dimension":[1,0,0,0,0,0,0],"defaultValue":0.2,"range":{"min":0.01,"max":1,"minInclusive":true,"maxInclusive":false},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.kepler-orbit","verification":"LIMITED"}
    ],
  },
  "elliptic-orbit": {
    ...{"profile":"elliptic-orbit","modelId":"education.kepler-orbit","modelVersion":1,"verification":"LIMITED","purpose":"Bound circular and elliptic two-body motion","scope":"Negative relative energy, eccentricity <= 0.8, periapsis outside separation floor, at most 64 s","executable":true,"rowFields":[],"maxRows":0},
    fields: [
      {"version":1,"fieldId":"education.kepler-orbit.min-separation","labelKey":"education.kepler-orbit.min-separation","unit":"m","displayUnits":["m","cm"],"dimension":[1,0,0,0,0,0,0],"defaultValue":0.2,"range":{"min":0.01,"max":0.6,"minInclusive":true,"maxInclusive":false},"errorCodes":["INVALID_UNIT","INVALID_RANGE","OUT_OF_RANGE","INVALID_PAYLOAD"],"warningCodes":[],"modelId":"education.kepler-orbit","verification":"LIMITED"}
    ],
  },
};
