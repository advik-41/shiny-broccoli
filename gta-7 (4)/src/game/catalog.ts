export const WORLD_HALF = 680;
export const WORLD_BOUNDS = {
  minX: -680,
  maxX: 680,
  minZ: -2720,
  maxZ: 680,
} as const;
export const ROAD_COORDS = [-360, -240, -120, 0, 120, 240, 360];
export const ROAD_WIDTH = 20;
export const HIGHWAY_COORD = 580;
export const COUNTRYSIDE_INTERCHANGE_Z = -1080;
export const NORTH_HWY_Z_START = -609;
export const NORTH_HWY_Z_END = -1651;
export const CITY2_GATEWAY_Z = -1680;
export const CITY2_ROAD_X = [-240, -120, 0, 120, 240];
export const CITY2_ROAD_Z = [-2160, -2040, -1920, -1800, -1680];

export type TimeMode = 0 | 1 | 2;
export type WeatherMode =
  | 'clear'
  | 'overcast'
  | 'drizzle'
  | 'rain'
  | 'storm'
  | 'hail'
  | 'fog'
  | 'heatwave'
  | 'dust_storm'
  | 'snow'
  | 'blizzard';
export const WEATHER_MODES: WeatherMode[] = [
  'clear',
  'overcast',
  'drizzle',
  'rain',
  'storm',
  'hail',
  'fog',
  'heatwave',
  'dust_storm',
  'snow',
  'blizzard',
];
export const WEATHER_LABELS: Record<WeatherMode, string> = {
  clear: 'Clear',
  overcast: 'Overcast',
  drizzle: 'Light Drizzle',
  rain: 'Heavy Rain',
  storm: 'Thunderstorm',
  hail: 'Hailstorm',
  fog: 'Dense Fog',
  heatwave: 'Heatwave',
  dust_storm: 'Dust Storm',
  snow: 'Snowfall',
  blizzard: 'Blizzard',
};
export type PanelKey = 'doorFL' | 'doorFR' | 'doorRL' | 'doorRR' | 'hood' | 'trunk';
export type PanelState = Record<PanelKey, boolean>;

export type InductionPartId = 'stock' | 'cai_tune' | 'twin_turbo' | 'supercharger' | 'quad_turbo';
export type ExhaustPartId = 'stock' | 'sport_catback' | 'titanium_straight' | 'hood_exit';
export type AeroPartId = 'stock' | 'street_lip' | 'gt_carbon' | 'time_attack';
export type ChassisPartId = 'stock' | 'carbon_strip' | 'roll_cage' | 'ballistic_armor';
export type SuspensionPartId = 'stock' | 'lowering_springs' | 'track_coilovers' | 'rally_lift';
export type TireCompoundId = 'stock' | 'sport_summer' | 'semi_slick' | 'all_terrain';
export type BrakeKitId = 'stock' | 'slotted_steel' | 'carbon_ceramic';
export type CoolingNosPartId = 'stock' | 'front_intercooler' | 'radiator_twin_nos';

export interface TuningState {
  carId: string;
  horsepower: number;
  turbos: number;
  maxBoost: number;
  tireGrip: number;
  brakeForce: number;
  rideHeight: number;
  paintColor: string;
  twoToneColor?: string;
  rimColor: string;
  caliperColor?: string;
  inductionPart?: InductionPartId;
  exhaustPart?: ExhaustPartId;
  aeroPart?: AeroPartId;
  chassisPart?: ChassisPartId;
  suspensionPart?: SuspensionPartId;
  tireCompound?: TireCompoundId;
  brakeKit?: BrakeKitId;
  coolingNosPart?: CoolingNosPartId;
  suspStiffness?: number;
  suspDamping?: number;
  suspTravel?: number;
}

export interface ControlSettingsState {
  throttleDelay: number;
  brakeDelay: number;
  steerSpeed: number;
  steerReturnSpeed: number;
  binds: {
    forward: string;
    backward: string;
    left: string;
    right: string;
    handbrake: string;
    nos: string;
  };
}

export const DEFAULT_CONTROL_SETTINGS: ControlSettingsState = {
  throttleDelay: 0.16,
  brakeDelay: 0.12,
  steerSpeed: 1.65,
  steerReturnSpeed: 3.6,
  binds: {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    handbrake: 'Space',
    nos: 'ShiftLeft',
  },
};

export interface CarDimensions {
  yBot: number;
  yBeltF: number;
  yBeltR: number;
  roofH: number;
  wheelR: number;
  wheelW: number;
}

export interface MechanicalFailureAlert {
  id:
    | 'oil'
    | 'coolant'
    | 'axle_fl'
    | 'axle_fr'
    | 'axle_rl'
    | 'axle_rr'
    | 'brakes'
    | 'transmission'
    | 'steering';
  label: string;
  detail: string;
  severity: 'warning' | 'critical';
}

export interface CarSuspensionDefaults {
  stiffness: number;
  damping: number;
  travelM: number;
  minRideClearance: number;
  antiRoll: number;
}

export type DrivetrainType = 'RWD' | 'AWD' | 'FWD' | 'EV' | 'TRACKED';

export interface CarSpec {
  id: string;
  name: string;
  category:
    | 'Hypercar'
    | 'Supercar'
    | '6x6 Truck'
    | 'Electric Truck'
    | 'Sports Coupe'
    | 'JDM Classic'
    | 'SUV'
    | 'Luxury SUV'
    | '4-Door Coupe'
    | 'Sedan'
    | 'Hot Hatch'
    | 'Tank'
    | 'Emergency'
    | 'Military';
  doors: 2 | 4;
  halfW: number;
  halfL: number;
  wheelbase: number;
  mass: number;
  aeroDrag: number;
  frontalAreaM2: number;
  stockVmaxMph: number;
  torqueNm: number;
  drivetrain: DrivetrainType;
  maxRpm: number;
  toughness: number;
  trafficWeight: number;
  isElectric?: boolean;
  fuelCapacityL?: number;
  fuelEconomyMult?: number;
  spawnable?: boolean;
  npcOnly?: boolean;
  dims: CarDimensions;
  suspensionDefaults: CarSuspensionDefaults;
  defaults: Omit<TuningState, 'carId'>;
}

export interface HouseCarSlot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type HouseStyle = 'gable' | 'modern' | 'l_wing' | 'ranch';

export interface HouseProperty {
  id: string;
  name: string;
  district: string;
  style: HouseStyle;
  houseX: number;
  houseY: number;
  houseZ: number;
  rotY: number;
  drivewayX: number;
  drivewayY: number;
  drivewayZ: number;
  drivewayYaw: number;
  carSlots: HouseCarSlot[];
}

export interface DrivewayCarEntry {
  uid: string;
  carId: string;
  paintColor: string;
  rimColor: string;
}

export const CAR_CATALOG: Record<string, CarSpec> = {
  amg_one: {
    id: 'amg_one',
    name: 'Mercedes-AMG ONE',
    category: 'Hypercar',
    doors: 2,
    halfW: 1.01,
    halfL: 2.36,
    wheelbase: 2.72,
    mass: 1695,
    aeroDrag: 0.28,
    frontalAreaM2: 1.92,
    stockVmaxMph: 219,
    torqueNm: 720,
    drivetrain: 'AWD',
    maxRpm: 11000,
    toughness: 0.74,
    trafficWeight: 0.004,
    fuelCapacityL: 58,
    fuelEconomyMult: 1.25,
    dims: { yBot: 0.13, yBeltF: 0.68, yBeltR: 0.78, roofH: 1.15, wheelR: 0.34, wheelW: 0.31 },
    suspensionDefaults: { stiffness: 1.48, damping: 1.38, travelM: 0.080, minRideClearance: 0.025, antiRoll: 1.45 },
    defaults: {
      horsepower: 1063,
      turbos: 1,
      maxBoost: 2.2,
      tireGrip: 1.44,
      brakeForce: 100,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#cbd5e1',
      rimColor: '#94a3b8',
    },
  },
  g63_6x6: {
    id: 'g63_6x6',
    name: 'AMG G63 6x6',
    category: '6x6 Truck',
    doors: 4,
    halfW: 1.06,
    halfL: 2.94,
    wheelbase: 3.12,
    mass: 3850,
    aeroDrag: 0.54,
    frontalAreaM2: 3.45,
    stockVmaxMph: 100,
    torqueNm: 760,
    drivetrain: 'AWD',
    maxRpm: 6800,
    toughness: 1.95,
    trafficWeight: 0.012,
    fuelCapacityL: 159,
    fuelEconomyMult: 1.35,
    dims: { yBot: 0.44, yBeltF: 1.38, yBeltR: 1.40, roofH: 2.21, wheelR: 0.47, wheelW: 0.33 },
    suspensionDefaults: { stiffness: 0.82, damping: 0.84, travelM: 0.195, minRideClearance: 0.065, antiRoll: 0.78 },
    defaults: {
      horsepower: 544,
      turbos: 2,
      maxBoost: 1.6,
      tireGrip: 1.15,
      brakeForce: 85,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#e2e8f0',
      rimColor: '#0f172a',
    },
  },
  chiron_ss: {
    id: 'chiron_ss',
    name: 'Bugatti Chiron SS',
    category: 'Hypercar',
    doors: 2,
    halfW: 1.02,
    halfL: 2.28,
    wheelbase: 2.71,
    mass: 1995,
    aeroDrag: 0.33,
    frontalAreaM2: 2.02,
    stockVmaxMph: 273,
    torqueNm: 1600,
    drivetrain: 'AWD',
    maxRpm: 7200,
    toughness: 0.80,
    trafficWeight: 0.003,
    fuelCapacityL: 100,
    fuelEconomyMult: 1.45,
    dims: { yBot: 0.14, yBeltF: 0.72, yBeltR: 0.84, roofH: 1.21, wheelR: 0.36, wheelW: 0.33 },
    suspensionDefaults: { stiffness: 1.35, damping: 1.28, travelM: 0.090, minRideClearance: 0.028, antiRoll: 1.35 },
    defaults: {
      horsepower: 1578,
      turbos: 4,
      maxBoost: 2.8,
      tireGrip: 1.48,
      brakeForce: 100,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#f97316',
      rimColor: '#0f172a',
    },
  },
  supra_mk5: {
    id: 'supra_mk5',
    name: 'GR Supra Mk5',
    category: 'Sports Coupe',
    doors: 2,
    halfW: 0.93,
    halfL: 2.19,
    wheelbase: 2.47,
    mass: 1520,
    aeroDrag: 0.32,
    frontalAreaM2: 2.08,
    stockVmaxMph: 155,
    torqueNm: 500,
    drivetrain: 'RWD',
    maxRpm: 7400,
    toughness: 0.90,
    trafficWeight: 0.045,
    fuelCapacityL: 52,
    fuelEconomyMult: 0.95,
    dims: { yBot: 0.15, yBeltF: 0.78, yBeltR: 0.86, roofH: 1.29, wheelR: 0.33, wheelW: 0.27 },
    suspensionDefaults: { stiffness: 1.12, damping: 1.08, travelM: 0.115, minRideClearance: 0.032, antiRoll: 1.12 },
    defaults: {
      horsepower: 382,
      turbos: 1,
      maxBoost: 1.4,
      tireGrip: 1.22,
      brakeForce: 90,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#dc2626',
      rimColor: '#1e293b',
    },
  },
  rsq8: {
    id: 'rsq8',
    name: 'Audi RS Q8',
    category: 'SUV',
    doors: 4,
    halfW: 1.00,
    halfL: 2.50,
    wheelbase: 2.99,
    mass: 2315,
    aeroDrag: 0.36,
    frontalAreaM2: 2.74,
    stockVmaxMph: 190,
    torqueNm: 800,
    drivetrain: 'AWD',
    maxRpm: 6800,
    toughness: 1.45,
    trafficWeight: 0.04,
    fuelCapacityL: 85,
    fuelEconomyMult: 1.15,
    dims: { yBot: 0.22, yBeltF: 1.06, yBeltR: 1.12, roofH: 1.69, wheelR: 0.39, wheelW: 0.29 },
    suspensionDefaults: { stiffness: 0.94, damping: 0.96, travelM: 0.145, minRideClearance: 0.042, antiRoll: 0.92 },
    defaults: {
      horsepower: 591,
      turbos: 2,
      maxBoost: 1.8,
      tireGrip: 1.24,
      brakeForce: 92,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#475569',
      rimColor: '#cbd5e1',
    },
  },
  bmw_5: {
    id: 'bmw_5',
    name: 'BMW M5 Sedan',
    category: 'Sedan',
    doors: 4,
    halfW: 0.95,
    halfL: 2.48,
    wheelbase: 2.98,
    mass: 1865,
    aeroDrag: 0.28,
    frontalAreaM2: 2.34,
    stockVmaxMph: 190,
    torqueNm: 750,
    drivetrain: 'AWD',
    maxRpm: 7200,
    toughness: 1.05,
    trafficWeight: 0.11,
    fuelCapacityL: 68,
    fuelEconomyMult: 1.0,
    dims: { yBot: 0.16, yBeltF: 0.92, yBeltR: 0.98, roofH: 1.47, wheelR: 0.35, wheelW: 0.27 },
    suspensionDefaults: { stiffness: 1.14, damping: 1.10, travelM: 0.118, minRideClearance: 0.034, antiRoll: 1.15 },
    defaults: {
      horsepower: 617,
      turbos: 2,
      maxBoost: 1.7,
      tireGrip: 1.25,
      brakeForce: 92,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#1d4ed8',
      rimColor: '#cbd5e1',
    },
  },
  audi_a3: {
    id: 'audi_a3',
    name: 'Audi RS3 Sedan',
    category: 'Sedan',
    doors: 4,
    halfW: 0.91,
    halfL: 2.25,
    wheelbase: 2.63,
    mass: 1570,
    aeroDrag: 0.29,
    frontalAreaM2: 2.18,
    stockVmaxMph: 180,
    torqueNm: 500,
    drivetrain: 'AWD',
    maxRpm: 7500,
    toughness: 1.00,
    trafficWeight: 0.16,
    fuelCapacityL: 55,
    fuelEconomyMult: 0.88,
    dims: { yBot: 0.16, yBeltF: 0.89, yBeltR: 0.95, roofH: 1.41, wheelR: 0.33, wheelW: 0.25 },
    suspensionDefaults: { stiffness: 1.10, damping: 1.04, travelM: 0.118, minRideClearance: 0.034, antiRoll: 1.08 },
    defaults: {
      horsepower: 401,
      turbos: 1,
      maxBoost: 1.5,
      tireGrip: 1.22,
      brakeForce: 88,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#10b981',
      rimColor: '#1e293b',
    },
  },
  yaris_grs: {
    id: 'yaris_grs',
    name: 'GR Yaris Rally',
    category: 'Hot Hatch',
    doors: 2,
    halfW: 0.90,
    halfL: 2.00,
    wheelbase: 2.56,
    mass: 1280,
    aeroDrag: 0.33,
    frontalAreaM2: 2.15,
    stockVmaxMph: 143,
    torqueNm: 400,
    drivetrain: 'AWD',
    maxRpm: 7400,
    toughness: 0.96,
    trafficWeight: 0.28,
    fuelCapacityL: 50,
    fuelEconomyMult: 0.78,
    dims: { yBot: 0.16, yBeltF: 0.88, yBeltR: 0.95, roofH: 1.45, wheelR: 0.32, wheelW: 0.24 },
    suspensionDefaults: { stiffness: 1.04, damping: 1.00, travelM: 0.132, minRideClearance: 0.038, antiRoll: 1.02 },
    defaults: {
      horsepower: 296,
      turbos: 1,
      maxBoost: 1.4,
      tireGrip: 1.28,
      brakeForce: 86,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#f8fafc',
      rimColor: '#0f172a',
    },
  },
  rav4: {
    id: 'rav4',
    name: 'RAV4 Adventure',
    category: 'SUV',
    doors: 4,
    halfW: 0.93,
    halfL: 2.30,
    wheelbase: 2.69,
    mass: 1710,
    aeroDrag: 0.35,
    frontalAreaM2: 2.65,
    stockVmaxMph: 118,
    torqueNm: 252,
    drivetrain: 'AWD',
    maxRpm: 6600,
    toughness: 1.32,
    trafficWeight: 0.22,
    fuelCapacityL: 55,
    fuelEconomyMult: 0.72,
    dims: { yBot: 0.22, yBeltF: 1.04, yBeltR: 1.08, roofH: 1.69, wheelR: 0.36, wheelW: 0.25 },
    suspensionDefaults: { stiffness: 0.72, damping: 0.76, travelM: 0.162, minRideClearance: 0.048, antiRoll: 0.74 },
    defaults: {
      horsepower: 219,
      turbos: 0,
      maxBoost: 0,
      tireGrip: 1.08,
      brakeForce: 80,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#0284c7',
      rimColor: '#64748b',
    },
  },
  merc_glc: {
    id: 'merc_glc',
    name: 'AMG GLC 63',
    category: 'SUV',
    doors: 4,
    halfW: 0.96,
    halfL: 2.36,
    wheelbase: 2.89,
    mass: 2055,
    aeroDrag: 0.34,
    frontalAreaM2: 2.58,
    stockVmaxMph: 174,
    torqueNm: 650,
    drivetrain: 'AWD',
    maxRpm: 7000,
    toughness: 1.38,
    trafficWeight: 0.08,
    fuelCapacityL: 66,
    fuelEconomyMult: 1.05,
    dims: { yBot: 0.21, yBeltF: 1.02, yBeltR: 1.07, roofH: 1.64, wheelR: 0.37, wheelW: 0.27 },
    suspensionDefaults: { stiffness: 0.98, damping: 0.96, travelM: 0.138, minRideClearance: 0.040, antiRoll: 0.96 },
    defaults: {
      horsepower: 469,
      turbos: 2,
      maxBoost: 1.6,
      tireGrip: 1.20,
      brakeForce: 88,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#94a3b8',
      rimColor: '#0f172a',
    },
  },
  range_rover: {
    id: 'range_rover',
    name: 'Range Rover SV',
    category: 'SUV',
    doors: 4,
    halfW: 1.02,
    halfL: 2.53,
    wheelbase: 3.00,
    mass: 2560,
    aeroDrag: 0.37,
    frontalAreaM2: 2.95,
    stockVmaxMph: 162,
    torqueNm: 750,
    drivetrain: 'AWD',
    maxRpm: 6600,
    toughness: 1.65,
    trafficWeight: 0.03,
    fuelCapacityL: 90,
    fuelEconomyMult: 1.12,
    dims: { yBot: 0.25, yBeltF: 1.18, yBeltR: 1.20, roofH: 1.87, wheelR: 0.40, wheelW: 0.29 },
    suspensionDefaults: { stiffness: 0.78, damping: 0.85, travelM: 0.175, minRideClearance: 0.052, antiRoll: 0.80 },
    defaults: {
      horsepower: 606,
      turbos: 2,
      maxBoost: 1.5,
      tireGrip: 1.16,
      brakeForce: 86,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#1e293b',
      rimColor: '#e2e8f0',
    },
  },
  tesla_cybertruck: {
    id: 'tesla_cybertruck',
    name: 'Tesla Cybertruck',
    category: 'Electric Truck',
    doors: 4,
    halfW: 1.10,
    halfL: 2.84,
    wheelbase: 3.63,
    mass: 3104,
    aeroDrag: 0.39,
    frontalAreaM2: 3.15,
    stockVmaxMph: 130,
    torqueNm: 1170,
    drivetrain: 'EV',
    maxRpm: 16000,
    toughness: 2.05,
    trafficWeight: 0.022,
    isElectric: true,
    fuelCapacityL: 123,
    fuelEconomyMult: 0.70,
    dims: { yBot: 0.36, yBeltF: 1.22, yBeltR: 1.32, roofH: 1.79, wheelR: 0.44, wheelW: 0.31 },
    suspensionDefaults: { stiffness: 0.92, damping: 0.96, travelM: 0.185, minRideClearance: 0.055, antiRoll: 0.95 },
    defaults: {
      horsepower: 845,
      turbos: 0,
      maxBoost: 0,
      tireGrip: 1.26,
      brakeForce: 94,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#cbd5e1',
      rimColor: '#0f172a',
    },
  },
  aston_valkyrie: {
    id: 'aston_valkyrie',
    name: 'Aston Martin Valkyrie',
    category: 'Hypercar',
    doors: 2,
    halfW: 0.99,
    halfL: 2.25,
    wheelbase: 2.74,
    mass: 1130,
    aeroDrag: 0.24,
    frontalAreaM2: 1.84,
    stockVmaxMph: 220,
    torqueNm: 900,
    drivetrain: 'RWD',
    maxRpm: 11100,
    toughness: 0.72,
    trafficWeight: 0.003,
    fuelCapacityL: 70,
    fuelEconomyMult: 1.32,
    dims: { yBot: 0.11, yBeltF: 0.62, yBeltR: 0.74, roofH: 1.07, wheelR: 0.34, wheelW: 0.32 },
    suspensionDefaults: { stiffness: 1.56, damping: 1.44, travelM: 0.072, minRideClearance: 0.024, antiRoll: 1.55 },
    defaults: {
      horsepower: 1160,
      turbos: 0,
      maxBoost: 0,
      tireGrip: 1.56,
      brakeForce: 105,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#064e3b',
      rimColor: '#0f172a',
    },
  },
  toyota_ae86: {
    id: 'toyota_ae86',
    name: 'Toyota AE86 Trueno',
    category: 'JDM Classic',
    doors: 2,
    halfW: 0.84,
    halfL: 2.09,
    wheelbase: 2.40,
    mass: 970,
    aeroDrag: 0.35,
    frontalAreaM2: 1.96,
    stockVmaxMph: 126,
    torqueNm: 225,
    drivetrain: 'RWD',
    maxRpm: 7800,
    toughness: 0.86,
    trafficWeight: 0.12,
    fuelCapacityL: 50,
    fuelEconomyMult: 0.75,
    dims: { yBot: 0.16, yBeltF: 0.80, yBeltR: 0.84, roofH: 1.33, wheelR: 0.30, wheelW: 0.21 },
    suspensionDefaults: { stiffness: 0.96, damping: 0.90, travelM: 0.125, minRideClearance: 0.036, antiRoll: 0.95 },
    defaults: {
      horsepower: 210,
      turbos: 0,
      maxBoost: 0,
      tireGrip: 1.18,
      brakeForce: 84,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#f8fafc',
      twoToneColor: '#0f172a',
      rimColor: '#1e293b',
    },
  },
  maybach_gls: {
    id: 'maybach_gls',
    name: 'Maybach GLS 600',
    category: 'Luxury SUV',
    doors: 4,
    halfW: 1.01,
    halfL: 2.60,
    wheelbase: 3.13,
    mass: 2785,
    aeroDrag: 0.36,
    frontalAreaM2: 2.98,
    stockVmaxMph: 155,
    torqueNm: 730,
    drivetrain: 'AWD',
    maxRpm: 6500,
    toughness: 1.58,
    trafficWeight: 0.025,
    fuelCapacityL: 90,
    fuelEconomyMult: 1.16,
    dims: { yBot: 0.22, yBeltF: 1.10, yBeltR: 1.15, roofH: 1.83, wheelR: 0.40, wheelW: 0.29 },
    suspensionDefaults: { stiffness: 0.74, damping: 0.88, travelM: 0.170, minRideClearance: 0.050, antiRoll: 0.78 },
    defaults: {
      horsepower: 550,
      turbos: 2,
      maxBoost: 1.5,
      tireGrip: 1.18,
      brakeForce: 90,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#0f172a',
      twoToneColor: '#d4b483',
      rimColor: '#e2e8f0',
    },
  },
  cls63_amg: {
    id: 'cls63_amg',
    name: 'Mercedes CLS 63 AMG',
    category: '4-Door Coupe',
    doors: 4,
    halfW: 0.94,
    halfL: 2.47,
    wheelbase: 2.87,
    mass: 1870,
    aeroDrag: 0.28,
    frontalAreaM2: 2.28,
    stockVmaxMph: 186,
    torqueNm: 800,
    drivetrain: 'AWD',
    maxRpm: 7000,
    toughness: 1.10,
    trafficWeight: 0.055,
    fuelCapacityL: 80,
    fuelEconomyMult: 1.08,
    dims: { yBot: 0.15, yBeltF: 0.87, yBeltR: 0.94, roofH: 1.40, wheelR: 0.35, wheelW: 0.27 },
    suspensionDefaults: { stiffness: 1.15, damping: 1.10, travelM: 0.116, minRideClearance: 0.034, antiRoll: 1.14 },
    defaults: {
      horsepower: 577,
      turbos: 2,
      maxBoost: 1.6,
      tireGrip: 1.28,
      brakeForce: 94,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#334155',
      rimColor: '#cbd5e1',
    },
  },
  apex_tank: {
    id: 'apex_tank',
    name: 'M1X Apex Tank',
    category: 'Tank',
    doors: 2,
    halfW: 1.68,
    halfL: 3.15,
    wheelbase: 4.10,
    mass: 24500,
    aeroDrag: 0.85,
    frontalAreaM2: 5.60,
    stockVmaxMph: 45,
    torqueNm: 3800,
    drivetrain: 'TRACKED',
    maxRpm: 3200,
    toughness: 3.40,
    trafficWeight: 0,
    spawnable: false,
    dims: { yBot: 0.36, yBeltF: 1.42, yBeltR: 1.42, roofH: 2.38, wheelR: 0.52, wheelW: 0.58 },
    suspensionDefaults: { stiffness: 1.75, damping: 1.55, travelM: 0.110, minRideClearance: 0.050, antiRoll: 1.80 },
    defaults: {
      horsepower: 1500,
      turbos: 2,
      maxBoost: 2.0,
      tireGrip: 1.38,
      brakeForce: 100,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#5c6b4d',
      rimColor: '#1f2937',
    },
  },
  military_patrol: {
    id: 'military_patrol',
    name: 'Sentinel Armored Patrol',
    category: 'Military',
    doors: 4,
    halfW: 1.08,
    halfL: 2.52,
    wheelbase: 3.08,
    mass: 3650,
    aeroDrag: 0.48,
    frontalAreaM2: 3.30,
    stockVmaxMph: 78,
    torqueNm: 1050,
    drivetrain: 'AWD',
    maxRpm: 5800,
    toughness: 2.15,
    trafficWeight: 0,
    spawnable: false,
    npcOnly: true,
    dims: { yBot: 0.40, yBeltF: 1.34, yBeltR: 1.36, roofH: 2.06, wheelR: 0.46, wheelW: 0.32 },
    suspensionDefaults: { stiffness: 1.12, damping: 1.08, travelM: 0.165, minRideClearance: 0.055, antiRoll: 1.10 },
    defaults: {
      horsepower: 480,
      turbos: 1,
      maxBoost: 1.6,
      tireGrip: 1.24,
      brakeForce: 90,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#4b5b3c',
      rimColor: '#111827',
    },
  },
  ambulance: {
    id: 'ambulance',
    name: 'Metro EMS Ambulance',
    category: 'Emergency',
    doors: 4,
    halfW: 1.10,
    halfL: 3.02,
    wheelbase: 3.65,
    mass: 3450,
    aeroDrag: 0.56,
    frontalAreaM2: 4.10,
    stockVmaxMph: 98,
    torqueNm: 820,
    drivetrain: 'RWD',
    maxRpm: 5600,
    toughness: 1.65,
    trafficWeight: 0,
    spawnable: false,
    npcOnly: true,
    dims: { yBot: 0.32, yBeltF: 1.36, yBeltR: 2.45, roofH: 2.60, wheelR: 0.42, wheelW: 0.28 },
    suspensionDefaults: { stiffness: 0.95, damping: 0.98, travelM: 0.145, minRideClearance: 0.045, antiRoll: 0.92 },
    defaults: {
      horsepower: 390,
      turbos: 1,
      maxBoost: 1.4,
      tireGrip: 1.12,
      brakeForce: 88,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#f8fafc',
      rimColor: '#94a3b8',
    },
  },
  fire_truck: {
    id: 'fire_truck',
    name: 'Metro Ladder Engine',
    category: 'Emergency',
    doors: 4,
    halfW: 1.24,
    halfL: 4.15,
    wheelbase: 4.65,
    mass: 9800,
    aeroDrag: 0.72,
    frontalAreaM2: 5.40,
    stockVmaxMph: 68,
    torqueNm: 2250,
    drivetrain: 'RWD',
    maxRpm: 4400,
    toughness: 2.45,
    trafficWeight: 0,
    spawnable: false,
    npcOnly: true,
    dims: { yBot: 0.38, yBeltF: 1.56, yBeltR: 2.75, roofH: 2.95, wheelR: 0.50, wheelW: 0.32 },
    suspensionDefaults: { stiffness: 1.25, damping: 1.18, travelM: 0.135, minRideClearance: 0.048, antiRoll: 1.18 },
    defaults: {
      horsepower: 560,
      turbos: 1,
      maxBoost: 1.8,
      tireGrip: 1.06,
      brakeForce: 92,
      rideHeight: 0,
      suspStiffness: 1.0,
      suspDamping: 1.0,
      suspTravel: 1.0,
      paintColor: '#dc2626',
      rimColor: '#cbd5e1',
    },
  },
};

export const CAR_LIST: CarSpec[] = Object.values(CAR_CATALOG).filter((c) => !c.npcOnly);

export function pickWeightedTrafficModel(rand: number): string {
  const r = Math.max(0, Math.min(0.999999, rand));
  let total = 0;
  for (let i = 0; i < CAR_LIST.length; i++) total += CAR_LIST[i].trafficWeight;
  let accum = 0;
  for (let i = 0; i < CAR_LIST.length; i++) {
    accum += CAR_LIST[i].trafficWeight / total;
    if (r <= accum) return CAR_LIST[i].id;
  }
  return CAR_LIST[0].id;
}

export const TRAFFIC_COLORS = [
  '#f8fafc',
  '#1e293b',
  '#64748b',
  '#1d4ed8',
  '#b91c1c',
  '#0f766e',
  '#d97706',
  '#cbd5e1',
];

export const PED_COLORS = ['#0ea5e9', '#f43f5e', '#10b981', '#eab308', '#a855f7', '#fb923c', '#e2e8f0'];

export interface RoadPolylineSpec {
  id: string;
  district: string;
  width: number;
  points: Array<{ x: number; z: number }>;
  isSuburbLoop?: boolean;
  isDirt?: boolean;
  isRacetrack?: boolean;
}

function sampleSmoothClosedOrOpen(
  ctrl: Array<[number, number]>,
  subdivs = 6
): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let s = 0; s < subdivs; s++) {
      const t = s / subdivs;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push({ x, z });
    }
  }
  const last = ctrl[ctrl.length - 1];
  out.push({ x: last[0], z: last[1] });
  return out;
}

const SUBURB_QUADRANTS: Array<{
  id: string;
  district: string;
  sx: number;
  sz: number;
  names: [string, string, string];
}> = [
  {
    id: 'sunset',
    district: 'Sunset Hills',
    sx: 1,
    sz: -1,
    names: ['Sunset Ridge Villa', 'Solstice Overlook', 'Ambercrest Residence'],
  },
  {
    id: 'hillcrest',
    district: 'Hillcrest Estates',
    sx: -1,
    sz: -1,
    names: ['Hillcrest Manor', 'Pineview Terrace', 'Summit Oak House'],
  },
  {
    id: 'coastal',
    district: 'Coastal Ridge',
    sx: 1,
    sz: 1,
    names: ['Coastal Breeze Villa', 'Bayview Point', 'Oceancrest Residence'],
  },
  {
    id: 'harbor',
    district: 'Harbor Ridge',
    sx: -1,
    sz: 1,
    names: ['Harbor Bluff House', 'Anchor Ridge Villa', 'Seabreeze Estates'],
  },
];

export const OUTER_NORTH_AVENUE_Z = -460;
export const OUTER_EAST_AVENUE_X = 450;

export const MILITARY_BASE = {
  name: 'Fort Apex Military Base',
  minX: -536,
  maxX: -384,
  minZ: 54,
  maxZ: 326,
  centerX: -460,
  centerZ: 190,
  gateX: -384,
  gateZ: 190,
  tankSpawn: { x: -492, y: 0.04, z: 248, yaw: Math.PI * 0.5 },
  tankSpawns: [
    { x: -492, y: 0.04, z: 214, yaw: Math.PI * 0.5 },
    { x: -492, y: 0.04, z: 248, yaw: Math.PI * 0.5 },
    { x: -492, y: 0.04, z: 282, yaw: Math.PI * 0.5 },
    { x: -428, y: 0.04, z: 152, yaw: -Math.PI * 0.5 },
  ],
} as const;

export const AIRPORT_ZONE = {
  name: 'Apex International Airport',
  minX: 48,
  maxX: 352,
  minZ: 382,
  maxZ: 538,
  centerX: 200,
  centerZ: 460,
  runwayZ: 498,
  runwayMinX: 66,
  runwayMaxX: 336,
  taxiwayZ: 454,
  apronMinX: 88,
  apronMaxX: 266,
  apronMinZ: 396,
  apronMaxZ: 444,
  terminalX: 180,
  terminalZ: 392,
  towerX: 284,
  towerZ: 412,
  accessRoadX: 120,
} as const;

export const CITY2_AIRPORT_ZONE = {
  name: 'Northbay Regional Airport',
  minX: 40,
  maxX: 560,
  minZ: -2640,
  maxZ: -2260,
  centerX: 300,
  centerZ: -2450,
  runwayZ: -2560,
  runwayMinX: 64,
  runwayMaxX: 534,
  taxiwayZ: -2472,
  apronMinX: 86,
  apronMaxX: 395,
  apronMinZ: -2425,
  apronMaxZ: -2325,
  terminalX: 220,
  terminalZ: -2296,
  towerX: 420,
  towerZ: -2338,
  accessRoadX: 120,
} as const;

export const DRAG_STRIP_ZONE = {
  name: 'Northbay Mile Dragway',
  minX: -248,
  maxX: -145,
  minZ: -2655,
  maxZ: -2170,
  laneCenterX: -180,
  returnLaneX: -222,
  startZ: -2210,
  quarterMileFinishZ: -2612,
  shutdownEndZ: -2645,
  stagingStartZ: -2175,
  width: 20,
} as const;

export const RACETRACK_ZONE = {
  name: 'Apex International Circuit',
  minX: 268,
  maxX: 604,
  minZ: -2185,
  maxZ: -1655,
  pitLaneX: 292,
  pitMinZ: -2060,
  pitMaxZ: -1760,
  mainStraightX: 318,
  startFinishZ: -1905,
  accessZ: -1920,
} as const;

export interface FarmZoneSpec {
  id: string;
  name: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  cropType: 'wheat' | 'corn' | 'pasture' | 'orchard';
  hasBarn?: boolean;
  hasSilos?: boolean;
}

export const FARM_ZONES: FarmZoneSpec[] = [
  { id: 'west_wheat', name: 'Heartland Wheat Estate', cx: -215, cz: -935, halfW: 62, halfD: 46, cropType: 'wheat', hasBarn: true, hasSilos: true },
  { id: 'west_pasture', name: 'Oakridge Dairy Paddock', cx: -355, cz: -1155, halfW: 64, halfD: 50, cropType: 'pasture', hasBarn: true },
  { id: 'west_corn', name: 'Valley Cornfield North', cx: -205, cz: -1345, halfW: 58, halfD: 44, cropType: 'corn' },
  { id: 'east_wheat', name: 'Suncrest Harvest Farm', cx: 225, cz: -935, halfW: 60, halfD: 46, cropType: 'wheat', hasBarn: true, hasSilos: true },
  { id: 'east_orchard', name: 'Meadowbrook Orchard', cx: 360, cz: -1175, halfW: 64, halfD: 50, cropType: 'orchard', hasBarn: true },
  { id: 'east_corn', name: 'Northwind Pasturelands', cx: 215, cz: -1355, halfW: 58, halfD: 44, cropType: 'pasture' },
];

export const CURVED_ROAD_SPECS: RoadPolylineSpec[] = (() => {
  const list: RoadPolylineSpec[] = [];

  // Westside S-curve scenic parkway routed cleanly west of x=-360 grid avenue
  const westPts = sampleSmoothClosedOrOpen(
    [
      [-368, -240],
      [-412, -205],
      [-420, -162],
      [-408, -134],
      [-368, -120],
    ],
    8
  );
  list.push({ id: 'west_parkway', district: 'Westside Retail', width: 13, points: westPts });

  // Outer West Suburban Estates loop (between Hillcrest and Fort Apex)
  const westParkLoop = sampleSmoothClosedOrOpen(
    [
      [-368, -240],
      [-430, -250],
      [-506, -246],
      [-514, -155],
      [-498, -76],
      [-432, -62],
      [-368, -60],
    ],
    6
  );
  list.push({ id: 'westpark_loop', district: 'Westpark Estates', width: 12.5, points: westParkLoop, isSuburbLoop: true });

  // Outer Southbank Suburban Estates loop (West of South Airport & South Connector)
  const southbankLoop = sampleSmoothClosedOrOpen(
    [
      [-240, 368],
      [-248, 434],
      [-298, 496],
      [-186, 514],
      [-86, 492],
      [-76, 424],
      [-120, 368],
    ],
    6
  );
  list.push({ id: 'southbank_loop', district: 'Southbank Suburbs', width: 12.5, points: southbankLoop, isSuburbLoop: true });

  // 4 Expanded Winding Suburban Roads centered around (±468, ±468), cleanly linking to ±360 grid ring
  SUBURB_QUADRANTS.forEach((q) => {
    const { sx, sz, id, district } = q;
    const mainLoop = sampleSmoothClosedOrOpen(
      [
        [sx * 360, sz * 368],
        [sx * 384, sz * 444],
        [sx * 442, sz * 520],
        [sx * 512, sz * 508],
        [sx * 526, sz * 442],
        [sx * 452, sz * 384],
        [sx * 368, sz * 360],
      ],
      6
    );
    list.push({ id: `${id}_loop`, district, width: 12.5, points: mainLoop, isSuburbLoop: true });

    const rawSpur = sampleSmoothClosedOrOpen(
      [
        [sx * 384, sz * 444],
        [sx * 432, sz * 450],
        [sx * 484, sz * 432],
        [sx * 526, sz * 442],
      ],
      6
    );
    if (rawSpur.length >= 4) {
      const p0 = rawSpur[0];
      const p1 = rawSpur[1];
      const l0 = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
      rawSpur[0] = { x: p0.x + ((p1.x - p0.x) / l0) * 3.5, z: p0.z + ((p1.z - p0.z) / l0) * 3.5 };
      const pL = rawSpur[rawSpur.length - 1];
      const pPrev = rawSpur[rawSpur.length - 2];
      const lL = Math.hypot(pPrev.x - pL.x, pPrev.z - pL.z) || 1;
      rawSpur[rawSpur.length - 1] = {
        x: pL.x + ((pPrev.x - pL.x) / lL) * 3.5,
        z: pL.z + ((pPrev.z - pL.z) / lL) * 3.5,
      };
    }
    list.push({ id: `${id}_spur`, district, width: 11, points: rawSpur, isSuburbLoop: true });
  });

  // Countryside Winding Dirt Roads branching East & West from the Countryside Interchange (0, -1080)
  const westDirtPts = sampleSmoothClosedOrOpen(
    [
      [-28, COUNTRYSIDE_INTERCHANGE_Z],
      [-115, COUNTRYSIDE_INTERCHANGE_Z],
      [-192, -975],
      [-310, -845],
      [-475, -885],
      [-538, -1080],
      [-460, -1268],
      [-298, -1372],
      [-165, -1225],
      [-115, COUNTRYSIDE_INTERCHANGE_Z],
      [-28, COUNTRYSIDE_INTERCHANGE_Z],
    ],
    6
  );
  list.push({ id: 'countryside_west_dirt', district: 'Countryside Valley', width: 11.5, points: westDirtPts, isDirt: true });

  const eastDirtPts = sampleSmoothClosedOrOpen(
    [
      [28, COUNTRYSIDE_INTERCHANGE_Z],
      [115, COUNTRYSIDE_INTERCHANGE_Z],
      [192, -970],
      [308, -838],
      [482, -892],
      [544, -1108],
      [462, -1285],
      [296, -1378],
      [165, -1220],
      [115, COUNTRYSIDE_INTERCHANGE_Z],
      [28, COUNTRYSIDE_INTERCHANGE_Z],
    ],
    6
  );
  list.push({ id: 'countryside_east_dirt', district: 'Countryside Valley', width: 11.5, points: eastDirtPts, isDirt: true });

  // City 2 Serpentine Coastal Suburbs (Bayview Terraces & Northshore Dunes west of x = -240)
  const city2SuburbMain = sampleSmoothClosedOrOpen(
    [
      [-248, -1680],
      [-345, -1695],
      [-475, -1730],
      [-535, -1835],
      [-445, -1915],
      [-335, -1920],
      [-248, -1920],
      [-340, -1928],
      [-520, -1995],
      [-538, -2105],
      [-430, -2165],
      [-315, -2160],
      [-248, -2160],
    ],
    6
  );
  list.push({ id: 'city2_bayview_loop', district: 'Bayview Terraces', width: 12.5, points: city2SuburbMain, isSuburbLoop: true });

  const city2NorthshoreLoop = sampleSmoothClosedOrOpen(
    [
      [-335, -1920],
      [-385, -1830],
      [-458, -1815],
      [-445, -1915],
    ],
    6
  );
  list.push({ id: 'city2_northshore_spur', district: 'Northshore Dunes', width: 11.0, points: city2NorthshoreLoop, isSuburbLoop: true });

  // City 2 Apex International Racetrack (East of x = 240, connected via z = -1920 paddock)
  const trackPts = sampleSmoothClosedOrOpen(
    [
      [318, -1905],
      [318, -2065],
      [355, -2148],
      [485, -2148],
      [575, -2055],
      [565, -1945],
      [512, -1875],
      [568, -1805],
      [540, -1695],
      [435, -1688],
      [345, -1745],
      [318, -1835],
      [318, -1905],
    ],
    7
  );
  list.push({ id: 'city2_racetrack', district: 'Apex International Circuit', width: 16.5, points: trackPts, isRacetrack: true });

  return list;
})();

export interface HouseLotBlueprint {
  id: string;
  name: string;
  district: string;
  style: HouseStyle;
  roadX: number;
  roadZ: number;
  roadTangentX: number;
  roadTangentZ: number;
  outwardSign: number;
  accentHex: string;
}

const HOUSE_ACCENTS = ['#b91c1c', '#0369a1', '#0f766e', '#7c2d12', '#1d4ed8', '#334155'];
const HOUSE_STYLES: HouseStyle[] = ['gable', 'modern', 'l_wing', 'ranch'];

export const SUBURB_HOUSE_BLUEPRINTS: HouseLotBlueprint[] = (() => {
  const lots: HouseLotBlueprint[] = [];
  let colorIdx = 0;

  SUBURB_QUADRANTS.forEach((q, qIdx) => {
    const loop = CURVED_ROAD_SPECS.find((r) => r.id === `${q.id}_loop`);
    if (!loop) return;
    const indices = [8, 17, 27];
    const outwardSigns = [1, -1, 1];
    indices.forEach((ptIdx, slotIdx) => {
      const p = loop.points[Math.min(loop.points.length - 2, ptIdx)];
      const pPrev = loop.points[Math.max(0, ptIdx - 1)];
      const pNext = loop.points[Math.min(loop.points.length - 1, ptIdx + 1)];
      let tx = pNext.x - pPrev.x;
      let tz = pNext.z - pPrev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;

      let nx = -tz;
      let nz = tx;
      const toOutX = p.x - q.sx * 452;
      const toOutZ = p.z - q.sz * 452;
      if (nx * toOutX + nz * toOutZ < 0) {
        nx = -nx;
        nz = -nz;
      }

      lots.push({
        id: `${q.id}_${slotIdx + 1}`,
        name: q.names[slotIdx],
        district: q.district,
        style: HOUSE_STYLES[(qIdx + slotIdx) % HOUSE_STYLES.length],
        roadX: p.x,
        roadZ: p.z,
        roadTangentX: nx,
        roadTangentZ: nz,
        outwardSign: outwardSigns[slotIdx],
        accentHex: HOUSE_ACCENTS[colorIdx++ % HOUSE_ACCENTS.length],
      });
    });
  });

  // Additional claimable estates along Outer Westpark & Southbank Suburban Loops
  const extraLoops = [
    { loopId: 'westpark_loop', district: 'Westpark Estates', prefix: 'westpark', names: ['Westpark Pines', 'Cedar Row Villa'], center: [-452, -160] },
    { loopId: 'southbank_loop', district: 'Southbank Suburbs', prefix: 'southbank', names: ['Southbank Manor', 'Jetstream Overlook'], center: [-190, 445] },
  ];
  extraLoops.forEach((el, eIdx) => {
    const loop = CURVED_ROAD_SPECS.find((r) => r.id === el.loopId);
    if (!loop) return;
    [12, 24].forEach((ptIdx, sIdx) => {
      const p = loop.points[Math.min(loop.points.length - 2, ptIdx)];
      const pPrev = loop.points[Math.max(0, ptIdx - 1)];
      const pNext = loop.points[Math.min(loop.points.length - 1, ptIdx + 1)];
      const tx = pNext.x - pPrev.x;
      const tz = pNext.z - pPrev.z;
      const len = Math.hypot(tx, tz) || 1;
      let nx = -tz / len;
      let nz = tx / len;
      const toOutX = p.x - el.center[0];
      const toOutZ = p.z - el.center[1];
      if (nx * toOutX + nz * toOutZ < 0) {
        nx = -nx;
        nz = -nz;
      }
      lots.push({
        id: `${el.prefix}_${sIdx + 1}`,
        name: el.names[sIdx],
        district: el.district,
        style: HOUSE_STYLES[(eIdx + sIdx + 1) % HOUSE_STYLES.length],
        roadX: p.x,
        roadZ: p.z,
        roadTangentX: nx,
        roadTangentZ: nz,
        outwardSign: sIdx === 0 ? 1 : -1,
        accentHex: HOUSE_ACCENTS[colorIdx++ % HOUSE_ACCENTS.length],
      });
    });
  });

  // City 2 Distinct Coastal / Modern Suburban Claimable Estates
  const bayviewLoop = CURVED_ROAD_SPECS.find((r) => r.id === 'city2_bayview_loop');
  if (bayviewLoop) {
    const c2Slots: Array<{ idx: number; id: string; name: string; district: string; outwardSign: number; style: HouseStyle; cx: number; cz: number }> = [
      { idx: 11, id: 'bayview_1', name: 'Bayview Glass Pavilion', district: 'Bayview Terraces', outwardSign: 1, style: 'modern', cx: -415, cz: -1810 },
      { idx: 18, id: 'bayview_2', name: 'Surfcrest Cantilever Villa', district: 'Bayview Terraces', outwardSign: 1, style: 'l_wing', cx: -415, cz: -1810 },
      { idx: 26, id: 'bayview_3', name: 'Terrace Overlook House', district: 'Bayview Terraces', outwardSign: -1, style: 'ranch', cx: -415, cz: -1810 },
      { idx: 49, id: 'northshore_1', name: 'Northshore Dunes Estate', district: 'Northshore Dunes', outwardSign: 1, style: 'modern', cx: -415, cz: -2060 },
      { idx: 56, id: 'northshore_2', name: 'Solmar Courtyard Residence', district: 'Northshore Dunes', outwardSign: 1, style: 'ranch', cx: -415, cz: -2060 },
      { idx: 64, id: 'northshore_3', name: 'Cypress Point Villa', district: 'Northshore Dunes', outwardSign: -1, style: 'l_wing', cx: -415, cz: -2060 },
    ];
    c2Slots.forEach((slot) => {
      const ptIdx = Math.min(bayviewLoop.points.length - 2, Math.max(1, slot.idx));
      const p = bayviewLoop.points[ptIdx];
      const pPrev = bayviewLoop.points[ptIdx - 1];
      const pNext = bayviewLoop.points[ptIdx + 1];
      const tx = pNext.x - pPrev.x;
      const tz = pNext.z - pPrev.z;
      const len = Math.hypot(tx, tz) || 1;
      let nx = -tz / len;
      let nz = tx / len;
      const toOutX = p.x - slot.cx;
      const toOutZ = p.z - slot.cz;
      if (nx * toOutX + nz * toOutZ < 0) {
        nx = -nx;
        nz = -nz;
      }
      lots.push({
        id: slot.id,
        name: slot.name,
        district: slot.district,
        style: slot.style,
        roadX: p.x,
        roadZ: p.z,
        roadTangentX: nx,
        roadTangentZ: nz,
        outwardSign: slot.outwardSign,
        accentHex: slot.district === 'Bayview Terraces' ? '#0284c7' : '#d97706',
      });
    });
  }

  return lots;
})();

const firstLot = (id: string) =>
  SUBURB_HOUSE_BLUEPRINTS.find((h) => h.id === id) || { roadX: 420, roadZ: -420 };

export const FUEL_STATIONS = [
  { id: 'fuel_north', name: 'Apex Fuel Station North', x: -68, z: -168, radius: 16.5 },
  { id: 'fuel_south', name: 'Apex Fuel Station South', x: 188, z: 168, radius: 16.5 },
  { id: 'fuel_countryside', name: 'Countryside Highway Fuel', x: -74, z: -1048, radius: 16.5 },
  { id: 'fuel_city2', name: 'Northbay Fuel Station', x: -68, z: -1860, radius: 16.5 },
] as const;

export const POI_LIST = [
  { name: 'Civic Plaza Roundabout', zone: 'Civic Plaza', x: 0, z: 34, color: '#38bdf8' },
  { name: 'APEX Tuning HQ', zone: 'Downtown Metropolis', x: 46, z: -24, color: '#f43f5e' },
  { name: 'Apex Fuel Station North', zone: 'Refuel & Supercharger', x: -68, z: -188, color: '#f59e0b' },
  { name: 'Apex Fuel Station South', zone: 'Refuel & Supercharger', x: 188, z: 148, color: '#f59e0b' },
  { name: 'Countryside Highway Exit & Farms', zone: 'Countryside Valley', x: -58, z: COUNTRYSIDE_INTERCHANGE_Z, color: '#84cc16' },
  { name: 'Heartland Wheat Estate', zone: 'Countryside Farms', x: -200, z: -975, color: '#eab308' },
  { name: 'Northbay City Downtown', zone: 'Northbay City', x: 0, z: -1892, color: '#38bdf8' },
  { name: 'Northbay Fuel Station', zone: 'Refuel & Supercharger', x: -68, z: -1860, color: '#f59e0b' },
  { name: 'Apex International Circuit', zone: 'Racetrack', x: RACETRACK_ZONE.mainStraightX, z: RACETRACK_ZONE.startFinishZ, color: '#ef4444' },
  { name: 'Northbay Mile Dragway', zone: 'Drag Strip', x: DRAG_STRIP_ZONE.laneCenterX, z: DRAG_STRIP_ZONE.startZ + 12, color: '#a855f7' },
  { name: 'Northbay Regional Airport', zone: 'City 2 Aviation', x: CITY2_AIRPORT_ZONE.terminalX, z: CITY2_AIRPORT_ZONE.terminalZ - 14, color: '#22d3ee' },
  {
    name: 'Bayview Terraces Suburbs',
    zone: 'City 2 Suburbs',
    x: firstLot('bayview_1').roadX,
    z: firstLot('bayview_1').roadZ,
    color: '#0ea5e9',
  },
  {
    name: 'Northshore Dunes Suburbs',
    zone: 'City 2 Suburbs',
    x: firstLot('northshore_1').roadX,
    z: firstLot('northshore_1').roadZ,
    color: '#f59e0b',
  },
  { name: 'Downtown Multi-Storey Garage', zone: 'Downtown Garage', x: 60, z: 22, color: '#22d3ee' },
  { name: 'Eastside Parking Garage', zone: 'Eastside Deck', x: 180, z: -98, color: '#22d3ee' },
  { name: 'Central Park', zone: 'Central Park District', x: -60, z: 32, color: '#22c55e' },
  { name: 'Central Park Car Park', zone: 'Park South Lot', x: -60, z: 145, color: '#34d399' },
  { name: 'Eastside Open Car Park', zone: 'Eastside Lots', x: 300, z: -145, color: '#38bdf8' },
  { name: 'Westside South Car Park', zone: 'Westside Lots', x: -300, z: 145, color: '#34d399' },
  { name: 'North Skyway Flyover', zone: 'North Skyway', x: -90, z: -120, color: '#facc15' },
  { name: 'East Skyway Flyover', zone: 'East Skyway', x: 120, z: -90, color: '#facc15' },
  { name: 'Westside Roadworks Zone', zone: 'Construction Sector', x: -120, z: 54, color: '#fb923c' },
  { name: 'Metro Supermarket & Lot', zone: 'Westside Retail', x: -180, z: -24, color: '#a855f7' },
  { name: 'Metro Police Precinct', zone: 'Police Precinct', x: -180, z: 32, color: '#3b82f6' },
  { name: 'St. Jude Hospital', zone: 'Medical Quarter', x: 180, z: 24, color: '#ef4444' },
  { name: 'Harbor Open Car Park', zone: 'Harbor Lots', x: -180, z: 145, color: '#38bdf8' },
  { name: 'Apex International Airport', zone: 'Aviation Hub', x: AIRPORT_ZONE.terminalX, z: AIRPORT_ZONE.terminalZ - 14, color: '#38bdf8' },
  { name: 'Fort Apex Military Base', zone: 'Restricted Base', x: MILITARY_BASE.gateX + 14, z: MILITARY_BASE.gateZ, color: '#84cc16' },
  { name: 'Northgate Commercial Strip', zone: 'Outer North City', x: 120, z: OUTER_NORTH_AVENUE_Z, color: '#a855f7' },
  { name: 'Eastgate Outer Boulevard', zone: 'Outer East Ring', x: OUTER_EAST_AVENUE_X, z: -120, color: '#38bdf8' },
  {
    name: 'Sunset Hills Suburbs',
    zone: 'Sunset Hills',
    x: firstLot('sunset_1').roadX,
    z: firstLot('sunset_1').roadZ,
    color: '#fb923c',
  },
  {
    name: 'Hillcrest Curved Estates',
    zone: 'Hillcrest Estates',
    x: firstLot('hillcrest_1').roadX,
    z: firstLot('hillcrest_1').roadZ,
    color: '#fb923c',
  },
  {
    name: 'Coastal Ridge Suburbs',
    zone: 'Coastal Ridge',
    x: firstLot('coastal_1').roadX,
    z: firstLot('coastal_1').roadZ,
    color: '#fb923c',
  },
  {
    name: 'Harbor Ridge Estates',
    zone: 'Harbor Ridge',
    x: firstLot('harbor_1').roadX,
    z: firstLot('harbor_1').roadZ,
    color: '#fb923c',
  },
  { name: 'North Highway Interchange', zone: 'Under-Highway Roundabout', x: 0, z: -HIGHWAY_COORD + 22, color: '#facc15' },
  { name: 'Perimeter Ring Highway', zone: 'Beltway Expressway', x: 95, z: -HIGHWAY_COORD + 6.5, color: '#facc15' },
];

export function getDistrictName(x: number, z: number, y: number): string {
  // City 2 Districts (north of z = -1590)
  if (z < -1590) {
    if (
      x >= CITY2_AIRPORT_ZONE.minX &&
      x <= CITY2_AIRPORT_ZONE.maxX &&
      z >= CITY2_AIRPORT_ZONE.minZ &&
      z <= CITY2_AIRPORT_ZONE.maxZ
    ) {
      return 'Northbay Regional Airport';
    }
    if (
      x >= DRAG_STRIP_ZONE.minX &&
      x <= DRAG_STRIP_ZONE.maxX &&
      z >= DRAG_STRIP_ZONE.minZ &&
      z <= DRAG_STRIP_ZONE.maxZ
    ) {
      return 'Northbay Mile Dragway';
    }
    if (
      x >= RACETRACK_ZONE.minX &&
      x <= RACETRACK_ZONE.maxX &&
      z >= RACETRACK_ZONE.minZ &&
      z <= RACETRACK_ZONE.maxZ
    ) {
      return 'Apex International Circuit';
    }
    if (x < -250 && z >= -2220 && z <= -1660) {
      return z < -1940 ? 'Northshore Dunes' : 'Bayview Terraces';
    }
    if (Math.hypot(x, z - CITY2_GATEWAY_Z) <= 36) {
      return 'Northbay Gateway';
    }
    if (Math.abs(x) <= 260 && z >= -2180 && z <= -1660) {
      return Math.abs(x) <= 130 && z >= -2050 && z <= -1790 ? 'Northbay City Downtown' : 'Northbay Midtown';
    }
    return 'Northbay Coast';
  }

  // Countryside Corridor & North Highway (z in [-1590..-620])
  if (z < -620) {
    if (Math.hypot(x, z - COUNTRYSIDE_INTERCHANGE_Z) <= 36) {
      return y >= 4.2 ? 'North Interstate Highway' : 'Countryside Exit Roundabout';
    }
    if (Math.abs(x) <= 26) {
      return 'North Interstate Highway';
    }
    for (let i = 0; i < FARM_ZONES.length; i++) {
      const f = FARM_ZONES[i];
      if (Math.abs(x - f.cx) <= f.halfW + 12 && Math.abs(z - f.cz) <= f.halfD + 12) {
        return f.name;
      }
    }
    return x < 0 ? 'West Countryside Valley' : 'East Countryside Valley';
  }

  // Garages
  if (Math.abs(x - 60) <= 27 && Math.abs(z - 60) <= 31) {
    if (y >= 7.5) return 'Downtown Garage · Deck 3';
    if (y >= 3.5) return 'Downtown Garage · Deck 2';
    return 'Downtown Garage · Ground';
  }
  if (Math.abs(x - 180) <= 27 && Math.abs(z + 60) <= 31) {
    if (y >= 7.5) return 'Eastside Garage · Deck 3';
    if (y >= 3.5) return 'Eastside Garage · Deck 2';
    return 'Eastside Garage · Ground';
  }
  // Flyovers
  if (Math.abs(x) <= 78 && Math.abs(z + 120) <= 8 && y >= 1.5) return 'North Skyway Flyover';
  if (Math.abs(x - 120) <= 8 && Math.abs(z) <= 78 && y >= 1.5) return 'East Skyway Flyover';
  // Under-Highway Roundabouts & Overpass Decks
  if (
    Math.hypot(x, z + HIGHWAY_COORD) <= 34 ||
    Math.hypot(x, z - HIGHWAY_COORD) <= 34 ||
    Math.hypot(x - HIGHWAY_COORD, z) <= 34 ||
    Math.hypot(x + HIGHWAY_COORD, z) <= 34
  ) {
    return y >= 4.2 ? 'Beltway Ring Highway' : 'Highway Interchange Roundabout';
  }
  // Beltway
  if (Math.abs(x) > HIGHWAY_COORD - 26 || Math.abs(z) > HIGHWAY_COORD - 26) return 'Beltway Ring Highway';
  // Airport & Military Base
  if (
    x >= AIRPORT_ZONE.minX &&
    x <= AIRPORT_ZONE.maxX &&
    z >= AIRPORT_ZONE.minZ &&
    z <= AIRPORT_ZONE.maxZ
  ) {
    return 'Apex International Airport';
  }
  if (
    x >= MILITARY_BASE.minX &&
    x <= MILITARY_BASE.maxX &&
    z >= MILITARY_BASE.minZ &&
    z <= MILITARY_BASE.maxZ
  ) {
    return 'Fort Apex Base';
  }
  // Suburb Hills
  if (x > 365 && z < -365) return 'Sunset Hills';
  if (x < -365 && z < -365) return 'Hillcrest Estates';
  if (x > 365 && z > 365) return 'Coastal Ridge';
  if (x < -365 && z > 365) return 'Harbor Ridge';
  // Outer Mixed City & Suburbs
  if (z < -365 && Math.abs(x) <= 365) return 'Northgate Commercial';
  if (x > 365 && Math.abs(z) <= 365) return 'Eastgate Outer Ring';
  if (x < -365 && z < -40) return 'Westpark Estates';
  if (z > 365 && x < -40) return 'Southbank Suburbs';
  // Core & Outer Grid Districts
  if (Math.hypot(x, z) < 42) return 'Civic Plaza';
  if (Math.abs(x + 60) < 55 && Math.abs(z - 60) < 55) return 'Central Park';
  if (Math.abs(x + 180) < 55 && Math.abs(z - 60) < 55) return 'Police Precinct';
  if (Math.abs(x - 180) < 55 && Math.abs(z - 60) < 55) return 'Medical Quarter';
  if (Math.abs(x + 180) < 55 && Math.abs(z + 60) < 55) return 'Westside Retail';
  if (x > 240) return 'Eastside Commerce';
  if (x < -240) return 'Westside Heights';
  if (z < -240) return 'Northgate District';
  if (z > 240) return 'Southside Harbor';
  return 'Downtown Metropolis';
}
