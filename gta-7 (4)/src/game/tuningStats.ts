import {
  AeroPartId,
  BrakeKitId,
  CarSpec,
  ChassisPartId,
  CoolingNosPartId,
  ExhaustPartId,
  InductionPartId,
  SuspensionPartId,
  TireCompoundId,
  TuningState,
  WeatherMode,
} from './catalog';

export type TuningCategoryKey =
  | 'induction'
  | 'exhaust'
  | 'aero'
  | 'chassis'
  | 'suspension'
  | 'tires'
  | 'brakes'
  | 'coolingNos';

export interface ResolvedParts {
  induction: InductionPartId;
  exhaust: ExhaustPartId;
  aero: AeroPartId;
  chassis: ChassisPartId;
  suspension: SuspensionPartId;
  tires: TireCompoundId;
  brakes: BrakeKitId;
  coolingNos: CoolingNosPartId;
}

export interface PartDefinition<T extends string = string> {
  id: T;
  category: TuningCategoryKey;
  name: string;
  evName?: string;
  summary: string;
  gains: string[];
  tradeoffs: string[];
  visualHint: string;
  hpMult: number;
  turbosOverride: number | null;
  boostBonusBar: number;
  massDeltaKg: number;
  massScale: number;
  toughnessMult: number;
  aeroDragMult: number;
  downforceBonusG: number;
  dryGripMult: number;
  wetGripMult: number;
  snowGripMult: number;
  offroadGripMult: number;
  brakeMult: number;
  rideHeightDelta: number;
  rollStiffnessMult: number;
  fuelBurnMult: number;
  thermalLoadMult: number;
  turboSpoolMult: number;
  nosPowerMult: number;
  nosCapacityMult: number;
  armorBulletShield: number;
}

export const INDUCTION_PARTS: Record<InductionPartId, PartDefinition<InductionPartId>> = {
  stock: {
    id: 'stock',
    category: 'induction',
    name: 'Factory Intake & ECU',
    evName: 'Factory Inverter Mapping',
    summary: 'OEM calibrated airbox and stock boost curve.',
    gains: ['Balanced reliability', 'OEM fuel efficiency'],
    tradeoffs: ['Baseline output'],
    visualHint: 'Stock engine bay appearance',
    hpMult: 1.0,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  cai_tune: {
    id: 'cai_tune',
    category: 'induction',
    name: 'Cold-Air Intake + Stage 1 ECU',
    evName: 'Dual-Inverter Overclock',
    summary: 'High-flow carbon cone intake paired with sharper timing & throttle.',
    gains: ['+12% Horsepower', 'Crisp throttle spool (+15%)'],
    tradeoffs: ['+5% Fuel consumption', '+4% Engine heat load'],
    visualHint: 'Exposed carbon cone filter & anodized intake tubing',
    hpMult: 1.12,
    turbosOverride: null,
    boostBonusBar: 0.15,
    massDeltaKg: -3,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.05,
    thermalLoadMult: 1.04,
    turboSpoolMult: 1.15,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  twin_turbo: {
    id: 'twin_turbo',
    category: 'induction',
    name: 'Twin Ball-Bearing Turbos',
    evName: 'Tri-Motor High-Voltage Pack',
    summary: 'Twin parallel snails with billet charge piping for strong mid-to-top pull.',
    gains: ['+38% Horsepower', '+1.0 BAR Boost', 'Twin turbo manifold'],
    tradeoffs: ['+28 kg weight', 'Noticeable boost lag (-18% spool)', '+20% Fuel & +16% Heat'],
    visualHint: 'Visible twin polished turbochargers & charge pipes in bay',
    hpMult: 1.38,
    turbosOverride: 2,
    boostBonusBar: 1.0,
    massDeltaKg: 28,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.2,
    thermalLoadMult: 1.16,
    turboSpoolMult: 0.82,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  supercharger: {
    id: 'supercharger',
    category: 'induction',
    name: 'Roots Blower Supercharger',
    evName: 'Track Discharge Capacitor Array',
    summary: 'Belt-driven roots compressor delivering zero-lag low-end punch.',
    gains: ['+31% Horsepower', 'Instant throttle response (+40%)'],
    tradeoffs: ['+48 kg heavy nose mass', '+24% Fuel burn', '+18% Heat & +3% Nose drag'],
    visualHint: 'Protruding polished supercharger blower & butterfly scoop through hood',
    hpMult: 1.31,
    turbosOverride: 0,
    boostBonusBar: 0,
    massDeltaKg: 48,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.03,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.24,
    thermalLoadMult: 1.18,
    turboSpoolMult: 1.4,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  quad_turbo: {
    id: 'quad_turbo',
    category: 'induction',
    name: 'Quad-Turbo Hyper Kit',
    evName: 'Quad-Motor Plaid Spec Matrix',
    summary: 'Extreme four-turbo billet setup built purely for straight-line Vmax.',
    gains: ['+70% Horsepower', '+1.85 BAR Peak Boost', 'Quad snail array'],
    tradeoffs: ['+58 kg mass', 'Heavy turbo lag (-32% spool)', '+38% Fuel & +30% Heat'],
    visualHint: 'Quad-turbo manifold layout & full charge-pipe cage under hood',
    hpMult: 1.7,
    turbosOverride: 4,
    boostBonusBar: 1.85,
    massDeltaKg: 58,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.02,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.38,
    thermalLoadMult: 1.3,
    turboSpoolMult: 0.68,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
};

export const EXHAUST_PARTS: Record<ExhaustPartId, PartDefinition<ExhaustPartId>> = {
  stock: {
    id: 'stock',
    category: 'exhaust',
    name: 'OEM Catalytic Exhaust',
    summary: 'Quiet, street-legal muffled exhaust system.',
    gains: ['Cool under-hood temps', 'Quiet cruising'],
    tradeoffs: ['Restricted upper-RPM flow'],
    visualHint: 'Factory rear exhaust tips',
    hpMult: 1.0,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  sport_catback: {
    id: 'sport_catback',
    category: 'exhaust',
    name: 'Valved Sport Cat-Back',
    summary: 'Free-flowing stainless mufflers with dual polished exits.',
    gains: ['+6% Horsepower', '-8 kg weight', '+6% Faster spool'],
    tradeoffs: ['+4% Fuel draw'],
    visualHint: 'Dual large polished stainless rear tailpipes',
    hpMult: 1.06,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: -8,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.04,
    thermalLoadMult: 1.02,
    turboSpoolMult: 1.06,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  titanium_straight: {
    id: 'titanium_straight',
    category: 'exhaust',
    name: 'Titanium Burnt Straight-Pipe',
    summary: 'Zero-muffler thin-wall titanium tubing shedding rear overhang mass.',
    gains: ['+13% Horsepower', '-18 kg weight', '+16% Faster turbo spool'],
    tradeoffs: ['+12% Heat load', '+8% Fuel burn'],
    visualHint: 'Quad burnt-blue titanium rear tips',
    hpMult: 1.13,
    turbosOverride: null,
    boostBonusBar: 0.08,
    massDeltaKg: -18,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.08,
    thermalLoadMult: 1.12,
    turboSpoolMult: 1.16,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  hood_exit: {
    id: 'hood_exit',
    category: 'exhaust',
    name: 'Twin Hood-Exit Screamers',
    summary: 'Short-runner dump pipes routed straight upward for zero backpressure.',
    gains: ['+21% Horsepower', '-24 kg weight', '+28% Turbo spool speed'],
    tradeoffs: ['+25% Engine thermal stress', '+13% Fuel consumption'],
    visualHint: 'Twin chrome dump stacks exiting through hood / engine cover',
    hpMult: 1.21,
    turbosOverride: null,
    boostBonusBar: 0.14,
    massDeltaKg: -24,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.02,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.13,
    thermalLoadMult: 1.25,
    turboSpoolMult: 1.28,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
};

export const AERO_PARTS: Record<AeroPartId, PartDefinition<AeroPartId>> = {
  stock: {
    id: 'stock',
    category: 'aero',
    name: 'Factory Body Aero',
    summary: 'Sleek OEM coefficient of drag for top speed efficiency.',
    gains: ['Lowest aero drag', 'Cleanest top speed'],
    tradeoffs: ['Minimal high-speed downforce'],
    visualHint: 'Clean OEM bodywork',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.0,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  street_lip: {
    id: 'street_lip',
    category: 'aero',
    name: 'Carbon Front Lip & Ducktail',
    summary: 'Subtle carbon front splitter and trunk ducktail for highway poise.',
    gains: ['+0.12G High-speed downforce', 'Crisp front turn-in'],
    tradeoffs: ['+5% Aero drag (Cd)', '+5 kg weight'],
    visualHint: 'Carbon front chin splitter & subtle rear ducktail lip',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 5,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.05,
    downforceBonusG: 0.12,
    dryGripMult: 1.02,
    wetGripMult: 1.01,
    snowGripMult: 1,
    offroadGripMult: 0.96,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  gt_carbon: {
    id: 'gt_carbon',
    category: 'aero',
    name: 'GT Carbon Wing & Splitter',
    summary: 'Twin-pylon carbon rear wing with front dive-plane canards.',
    gains: ['+0.32G Cornering downforce', '+6% High-speed grip'],
    tradeoffs: ['+16% Aero drag (-Vmax)', '+18 kg aero assembly'],
    visualHint: 'Twin-pylon GT carbon rear wing, extended splitter & canards',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 18,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.16,
    downforceBonusG: 0.32,
    dryGripMult: 1.04,
    wetGripMult: 1.02,
    snowGripMult: 1,
    offroadGripMult: 0.92,
    brakeMult: 1.02,
    rideHeightDelta: 0,
    rollStiffnessMult: 1.04,
    fuelBurnMult: 1.03,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  time_attack: {
    id: 'time_attack',
    category: 'aero',
    name: 'Time-Attack Swan-Neck Kit',
    summary: 'Full track-day aero package with swan-neck GT wing and diffuser fins.',
    gains: ['+0.56G Massive downforce', '+8% Braking stability'],
    tradeoffs: ['+28% Aero drag (sharp Vmax drop)', '+30 kg weight'],
    visualHint: 'Large swan-neck carbon wing, aggressive splitter & rear diffuser strakes',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 30,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.28,
    downforceBonusG: 0.56,
    dryGripMult: 1.07,
    wetGripMult: 1.03,
    snowGripMult: 1,
    offroadGripMult: 0.86,
    brakeMult: 1.05,
    rideHeightDelta: 0,
    rollStiffnessMult: 1.08,
    fuelBurnMult: 1.06,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
};

export const CHASSIS_PARTS: Record<ChassisPartId, PartDefinition<ChassisPartId>> = {
  stock: {
    id: 'stock',
    category: 'chassis',
    name: 'Factory Monocoque',
    summary: 'Standard OEM frame stiffness and crash crumple zones.',
    gains: ['Balanced weight & safety'],
    tradeoffs: ['Baseline toughness'],
    visualHint: 'Stock panels & interior',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1.0,
    toughnessMult: 1.0,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  carbon_strip: {
    id: 'carbon_strip',
    category: 'chassis',
    name: 'Dry-Carbon Weight Strip',
    summary: 'Carbon-weave hood plus stripped sound deadening for sharper P/W.',
    gains: ['-12% Total vehicle mass', '+6% Braking agility'],
    tradeoffs: ['-24% Crash toughness (crumples faster)', 'Less ramming weight'],
    visualHint: 'Exposed weave carbon-fiber hood panel',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: -40,
    massScale: 0.88,
    toughnessMult: 0.76,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1.03,
    wetGripMult: 1.0,
    snowGripMult: 1.0,
    offroadGripMult: 1.02,
    brakeMult: 1.05,
    rideHeightDelta: 0,
    rollStiffnessMult: 1.06,
    fuelBurnMult: 0.94,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  roll_cage: {
    id: 'roll_cage',
    category: 'chassis',
    name: '6-Point Chromoly Roll Cage',
    summary: 'Welded tubular cabin cage resisting roof crush and heavy impacts.',
    gains: ['+30% Crash toughness', '+12% Roll stiffness'],
    tradeoffs: ['+46 kg mass penalty'],
    visualHint: 'Visible tubular cabin roll cage bars behind seats & A-pillars',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 46,
    massScale: 1,
    toughnessMult: 1.3,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1.01,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1.12,
    fuelBurnMult: 1.02,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0.18,
  },
  ballistic_armor: {
    id: 'ballistic_armor',
    category: 'chassis',
    name: 'Armored Interceptor Plating',
    summary: 'Heavy Kevlar doors, steel ram guard & reinforced glass for pursuits.',
    gains: ['+75% Structural toughness', '+58% Occupant gunfire shielding', 'High ramming force'],
    tradeoffs: ['+320 kg heavy weight (slower acceleration)', '+12% Fuel burn', '-6% Cornering bite'],
    visualHint: 'Heavy steel push-bumper ram bar, armored side skirts & rear louvers',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 320,
    massScale: 1,
    toughnessMult: 1.75,
    aeroDragMult: 1.06,
    downforceBonusG: 0,
    dryGripMult: 0.94,
    wetGripMult: 0.96,
    snowGripMult: 0.98,
    offroadGripMult: 0.96,
    brakeMult: 0.92,
    rideHeightDelta: 0,
    rollStiffnessMult: 0.94,
    fuelBurnMult: 1.12,
    thermalLoadMult: 1.05,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0.58,
  },
};

export const SUSPENSION_PARTS: Record<SuspensionPartId, PartDefinition<SuspensionPartId>> = {
  stock: {
    id: 'stock',
    category: 'suspension',
    name: 'OEM Suspension Dampers',
    summary: 'Balanced street ride height able to clear mild bumps safely.',
    gains: ['Balanced ride & kerb compliance'],
    tradeoffs: ['Moderate body roll in hard corners'],
    visualHint: 'Stock stance & wheel gap',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  lowering_springs: {
    id: 'lowering_springs',
    category: 'suspension',
    name: 'Sport Lowering Springs',
    summary: 'Drops chassis center of gravity 3 cm with firmer progressive rates.',
    gains: ['-3 cm Lowered stance', '+6% Dry grip', '+20% Roll control'],
    tradeoffs: ['-15% Offroad traction', 'Lower kerb clearance'],
    visualHint: 'Tight lowered street stance (-3 cm)',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: -4,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 0.98,
    downforceBonusG: 0.03,
    dryGripMult: 1.06,
    wetGripMult: 1.02,
    snowGripMult: 0.94,
    offroadGripMult: 0.85,
    brakeMult: 1.02,
    rideHeightDelta: -0.03,
    rollStiffnessMult: 1.2,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  track_coilovers: {
    id: 'track_coilovers',
    category: 'suspension',
    name: 'Monotube Track Coilovers',
    summary: 'Slammed -5 cm track setup with negative camber and ultra-stiff springs.',
    gains: ['-5 cm Slammed stance', '+12% Dry grip', '+38% Anti-roll stability'],
    tradeoffs: ['-30% Offroad traction', 'Strict kerb sensitivity (low ground clearance)'],
    visualHint: 'Slammed stance (-5 cm) with visible negative wheel camber & gold reservoirs',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: -8,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 0.96,
    downforceBonusG: 0.06,
    dryGripMult: 1.12,
    wetGripMult: 1.03,
    snowGripMult: 0.86,
    offroadGripMult: 0.7,
    brakeMult: 1.04,
    rideHeightDelta: -0.05,
    rollStiffnessMult: 1.38,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  rally_lift: {
    id: 'rally_lift',
    category: 'suspension',
    name: 'Long-Travel Rally Lift',
    summary: 'Raised +9 cm desert/gravel dampers built to jump kerbs cleanly.',
    gains: ['+9 cm Lifted stance', '+32% Offroad grip', '+20% Snow traction', 'Clears kerbs cleanly'],
    tradeoffs: ['-8% Dry asphalt bite', '+24% Body roll', '+9% Aero drag'],
    visualHint: 'Tall lifted stance (+9 cm) with extended coil springs',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 24,
    massScale: 1,
    toughnessMult: 1.06,
    aeroDragMult: 1.09,
    downforceBonusG: 0,
    dryGripMult: 0.92,
    wetGripMult: 1.04,
    snowGripMult: 1.2,
    offroadGripMult: 1.32,
    brakeMult: 0.97,
    rideHeightDelta: 0.09,
    rollStiffnessMult: 0.76,
    fuelBurnMult: 1.04,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
};

export const TIRE_COMPOUNDS: Record<TireCompoundId, PartDefinition<TireCompoundId>> = {
  stock: {
    id: 'stock',
    category: 'tires',
    name: 'All-Season Touring Radial',
    summary: 'Predictable compound balancing rain drainage and street mileage.',
    gains: ['Balanced wet & dry wear'],
    tradeoffs: ['Medium cornering peak'],
    visualHint: 'Clean blackwall street tread',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1.0,
    wetGripMult: 1.0,
    snowGripMult: 1.0,
    offroadGripMult: 1.0,
    brakeMult: 1.0,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  sport_summer: {
    id: 'sport_summer',
    category: 'tires',
    name: 'UHP Summer Max-Performance',
    summary: 'Sticky silica compound tailored for warm tarmac & braking.',
    gains: ['+12% Dry asphalt grip', '+6% Braking grip'],
    tradeoffs: ['-12% Rain grip', '-32% Snow grip', '-16% Grass traction'],
    visualHint: 'Low-profile directional sidewall lettering',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: -2,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1.12,
    wetGripMult: 0.88,
    snowGripMult: 0.68,
    offroadGripMult: 0.84,
    brakeMult: 1.06,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.02,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  semi_slick: {
    id: 'semi_slick',
    category: 'tires',
    name: 'R-Compound Semi-Slicks',
    summary: 'Competition track rubber with minimal grooves for maximum dry G-load.',
    gains: ['+25% Dry tarmac grip', '+12% Launch & braking'],
    tradeoffs: ['-26% Heavy rain grip (hydroplanes)', '-50% Snow grip', '-34% Grass traction'],
    visualHint: 'Wide racing slick shoulders with yellow track sidewall stencil',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: -4,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.01,
    downforceBonusG: 0,
    dryGripMult: 1.25,
    wetGripMult: 0.74,
    snowGripMult: 0.5,
    offroadGripMult: 0.66,
    brakeMult: 1.12,
    rideHeightDelta: 0,
    rollStiffnessMult: 1.05,
    fuelBurnMult: 1.04,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  all_terrain: {
    id: 'all_terrain',
    category: 'tires',
    name: 'Reinforced All-Terrain Knobby',
    summary: 'Deep shoulder blocks designed for storms, snowfall, and offroad shortcuts.',
    gains: ['+52% Snow grip', '+45% Offroad grip', '+22% Rain evacuation'],
    tradeoffs: ['-11% Dry asphalt apex grip', '+10 kg rotating mass', '+4% Fuel burn'],
    visualHint: 'Chunky rugged tread blocks & reinforced sidewall lugs',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 10,
    massScale: 1,
    toughnessMult: 1.03,
    aeroDragMult: 1.03,
    downforceBonusG: 0,
    dryGripMult: 0.89,
    wetGripMult: 1.22,
    snowGripMult: 1.52,
    offroadGripMult: 1.45,
    brakeMult: 0.94,
    rideHeightDelta: 0.015,
    rollStiffnessMult: 0.95,
    fuelBurnMult: 1.04,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
};

export const BRAKE_KITS: Record<BrakeKitId, PartDefinition<BrakeKitId>> = {
  stock: {
    id: 'stock',
    category: 'brakes',
    name: 'OEM Vented Steel Discs',
    summary: 'Dependable factory rotors for street braking.',
    gains: ['Consistent cold bite'],
    tradeoffs: ['Baseline stopping distance'],
    visualHint: 'Standard steel rotors & OEM calipers',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1.0,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  slotted_steel: {
    id: 'slotted_steel',
    category: 'brakes',
    name: 'Slotted 4-Piston Steel Kit',
    summary: 'Slotted iron rotors with 4-piston monoblock calipers for strong wet/dry bite.',
    gains: ['+16% Stopping force', 'Better wet pad wipe'],
    tradeoffs: ['+8 kg unsprung rotor mass'],
    visualHint: 'Oversized slotted steel rotors & painted 4-pot calipers',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 8,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1.03,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1.16,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
  carbon_ceramic: {
    id: 'carbon_ceramic',
    category: 'brakes',
    name: '6-Piston Carbon-Ceramic',
    summary: 'Lightweight cross-drilled ceramic rotors built for repeated 200 mph stops.',
    gains: ['+32% Stopping power', '-10 kg unsprung mass'],
    tradeoffs: ['-5% Cold wet bite'],
    visualHint: 'Large dark cross-drilled ceramic discs & 6-pot monoblock calipers',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: -10,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1.01,
    wetGripMult: 0.95,
    snowGripMult: 0.96,
    offroadGripMult: 1,
    brakeMult: 1.32,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1,
    turboSpoolMult: 1,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  },
};

export const COOLING_NOS_PARTS: Record<CoolingNosPartId, PartDefinition<CoolingNosPartId>> = {
  stock: {
    id: 'stock',
    category: 'coolingNos',
    name: 'Stock Cooling & Single Bottle',
    summary: 'Standard radiator core and reserve nitrous line.',
    gains: ['Clean front bumper flow'],
    tradeoffs: ['Heats faster under heavy boost'],
    visualHint: 'OEM radiator behind grille',
    hpMult: 1,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 0,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 1.0,
    turboSpoolMult: 1,
    nosPowerMult: 1.0,
    nosCapacityMult: 1.0,
    armorBulletShield: 0,
  },
  front_intercooler: {
    id: 'front_intercooler',
    category: 'coolingNos',
    name: 'Front-Mount Race Intercooler',
    summary: 'Thick bar-and-plate front core cutting thermal soak on high-boost runs.',
    gains: ['-28% Thermal engine wear', '+4% Charge cooling HP'],
    tradeoffs: ['+14 kg front overhang mass', '+3% Nose drag'],
    visualHint: 'Exposed brushed-aluminum FMIC behind lower front bumper',
    hpMult: 1.04,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 14,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.03,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1,
    thermalLoadMult: 0.72,
    turboSpoolMult: 1.04,
    nosPowerMult: 1.08,
    nosCapacityMult: 1.15,
    armorBulletShield: 0,
  },
  radiator_twin_nos: {
    id: 'radiator_twin_nos',
    category: 'coolingNos',
    name: 'Alloy Radiator & Twin N2O Rig',
    summary: 'Dual-pass alloy core paired with twin nitrous bottles & purge solenoids.',
    gains: ['-42% Thermal wear', '+50% N2O surge & capacity'],
    tradeoffs: ['+24 kg weight', '+7% Drag', '+10% Fuel burn while spraying'],
    visualHint: 'Oversized FMIC + visible blue twin N2O cylinders in bay/trunk',
    hpMult: 1.06,
    turbosOverride: null,
    boostBonusBar: 0,
    massDeltaKg: 24,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.07,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.04,
    thermalLoadMult: 0.58,
    turboSpoolMult: 1.08,
    nosPowerMult: 1.45,
    nosCapacityMult: 1.55,
    armorBulletShield: 0,
  },
};

export interface WeatherConfig {
  mode: WeatherMode;
  label: string;
  description: string;
  gripAsphalt: number;
  gripWetMult: number;
  gripSnowMult: number;
  gripDustMult: number;
  wetness: number;
  rainIntensity: number;
  snowIntensity: number;
  hailIntensity: number;
  dustIntensity: number;
  fogDensity: number;
  thermalLoadMult: number;
  durationSeconds: number;
}

export const WEATHER_CONFIGS: Record<WeatherMode, WeatherConfig> = {
  clear: {
    mode: 'clear',
    label: 'Clear Skies',
    description: 'Dry tarmac, peak visibility, and optimal tire temperatures.',
    gripAsphalt: 1.0,
    gripWetMult: 0,
    gripSnowMult: 0,
    gripDustMult: 0,
    wetness: 0,
    rainIntensity: 0,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.00105,
    thermalLoadMult: 1.0,
    durationSeconds: 195,
  },
  overcast: {
    mode: 'overcast',
    label: 'Overcast',
    description: 'Cool cloud deck with muted sunlight and steady pavement grip.',
    gripAsphalt: 0.98,
    gripWetMult: 0.05,
    gripSnowMult: 0,
    gripDustMult: 0,
    wetness: 0.12,
    rainIntensity: 0,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.00165,
    thermalLoadMult: 0.92,
    durationSeconds: 160,
  },
  drizzle: {
    mode: 'drizzle',
    label: 'Light Drizzle',
    description: 'Damp sheen on city asphalt reducing dry rubber bite slightly.',
    gripAsphalt: 0.89,
    gripWetMult: 0.45,
    gripSnowMult: 0,
    gripDustMult: 0,
    wetness: 0.48,
    rainIntensity: 0.34,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.0024,
    thermalLoadMult: 0.86,
    durationSeconds: 145,
  },
  rain: {
    mode: 'rain',
    label: 'Heavy Rain',
    description: 'Standing water causes hydroplaning on semi-slick compounds.',
    gripAsphalt: 0.77,
    gripWetMult: 0.85,
    gripSnowMult: 0,
    gripDustMult: 0,
    wetness: 0.88,
    rainIntensity: 0.72,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.0036,
    thermalLoadMult: 0.8,
    durationSeconds: 175,
  },
  storm: {
    mode: 'storm',
    label: 'Thunderstorm',
    description: 'Severe downpour, crosswinds, and lightning requiring careful braking.',
    gripAsphalt: 0.67,
    gripWetMult: 1.0,
    gripSnowMult: 0,
    gripDustMult: 0,
    wetness: 1.0,
    rainIntensity: 1.0,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.0049,
    thermalLoadMult: 0.75,
    durationSeconds: 160,
  },
  hail: {
    mode: 'hail',
    label: 'Hailstorm',
    description: 'Pelting ice pellets and slushy asphalt reduce braking and cornering bite.',
    gripAsphalt: 0.62,
    gripWetMult: 0.65,
    gripSnowMult: 0.48,
    gripDustMult: 0,
    wetness: 0.92,
    rainIntensity: 0.35,
    snowIntensity: 0,
    hailIntensity: 1.0,
    dustIntensity: 0,
    fogDensity: 0.0044,
    thermalLoadMult: 0.70,
    durationSeconds: 155,
  },
  fog: {
    mode: 'fog',
    label: 'Dense Fog',
    description: 'Thick coastal fog cuts sightlines across the highway overpass.',
    gripAsphalt: 0.93,
    gripWetMult: 0.2,
    gripSnowMult: 0,
    gripDustMult: 0,
    wetness: 0.28,
    rainIntensity: 0,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.0086,
    thermalLoadMult: 0.9,
    durationSeconds: 145,
  },
  heatwave: {
    mode: 'heatwave',
    label: 'Heatwave',
    description: 'Scorching air increases tarmac bite slightly while taxing engine cooling.',
    gripAsphalt: 1.03,
    gripWetMult: 0,
    gripSnowMult: 0,
    gripDustMult: 0,
    wetness: 0,
    rainIntensity: 0,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.0014,
    thermalLoadMult: 1.38,
    durationSeconds: 185,
  },
  dust_storm: {
    mode: 'dust_storm',
    label: 'Dust Storm',
    description: 'Gale-force ochre grit blankets roads, cutting visibility and slick tire grip.',
    gripAsphalt: 0.84,
    gripWetMult: 0,
    gripSnowMult: 0,
    gripDustMult: 0.68,
    wetness: 0,
    rainIntensity: 0,
    snowIntensity: 0,
    hailIntensity: 0,
    dustIntensity: 1.0,
    fogDensity: 0.0078,
    thermalLoadMult: 1.24,
    durationSeconds: 165,
  },
  snow: {
    mode: 'snow',
    label: 'Snowfall',
    description: 'Drifting snow reduces summer & slick tire grip unless fitted with All-Terrains.',
    gripAsphalt: 0.58,
    gripWetMult: 0.25,
    gripSnowMult: 1.0,
    gripDustMult: 0,
    wetness: 0.55,
    rainIntensity: 0,
    snowIntensity: 0.88,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.0052,
    thermalLoadMult: 0.68,
    durationSeconds: 180,
  },
  blizzard: {
    mode: 'blizzard',
    label: 'Severe Blizzard',
    description: 'Whiteout wind-driven snowdrifts demand all-terrain tires and careful throttle.',
    gripAsphalt: 0.48,
    gripWetMult: 0.2,
    gripSnowMult: 1.0,
    gripDustMult: 0,
    wetness: 0.65,
    rainIntensity: 0,
    snowIntensity: 1.0,
    hailIntensity: 0,
    dustIntensity: 0,
    fogDensity: 0.0074,
    thermalLoadMult: 0.58,
    durationSeconds: 185,
  },
};

export interface DerivedTuningStats {
  parts: ResolvedParts;
  horsepower: number;
  torqueNm: number;
  turbos: number;
  maxBoost: number;
  tireGrip: number;
  wetTireGrip: number;
  snowTireGrip: number;
  offroadTireGrip: number;
  brakeForce: number;
  rideHeight: number;
  suspStiffnessMult: number;
  suspDampingMult: number;
  suspTravelMult: number;
  effectiveSuspStiffness: number;
  effectiveSuspDamping: number;
  effectiveSuspTravelM: number;
  effectiveAntiRoll: number;
  calibratedAeroK: number;
  totalMassKg: number;
  toughnessMult: number;
  aeroDragMult: number;
  downforceBonusG: number;
  rollStiffnessMult: number;
  fuelBurnMult: number;
  thermalLoadMult: number;
  turboSpoolMult: number;
  nosPowerMult: number;
  nosCapacityMult: number;
  armorBulletShield: number;
  powerToWeightHpPerTon: number;
  estZeroToSixtySec: number;
  estTopSpeedMph: number;
}

const MID_REAR_ENGINE_CARS = new Set([
  'amg_one',
  'chiron_ss',
  'jesko',
  'f8_tributo',
  'huracan_evo',
  'porsche_911',
  'porsche_911_cop',
]);

const HYPER_TRACK_CARS = new Set(['amg_one', 'chiron_ss', 'jesko', 'f8_tributo', 'huracan_evo']);
const HEAVY_UTILITY_CARS = new Set(['g63_6x6', 'tesla_cybertruck', 'fire_truck', 'ambulance', 'military_patrol']);

export function isPartCompatibleWithCar(
  spec: CarSpec,
  category: TuningCategoryKey,
  partId: string
): boolean {
  if (partId === 'stock') return true;
  if (spec.category === 'Tank') {
    if (category === 'induction') return partId === 'cai_tune';
    if (category === 'chassis') return partId === 'roll_cage' || partId === 'ballistic_armor';
    if (category === 'brakes') return partId === 'slotted_steel';
    if (category === 'coolingNos') return partId === 'front_intercooler' || partId === 'radiator_twin_nos';
    return false;
  }
  if (spec.isElectric) {
    if (category === 'exhaust') return false;
  }
  if (category === 'exhaust' && partId === 'hood_exit' && MID_REAR_ENGINE_CARS.has(spec.id)) {
    return false;
  }
  if (category === 'suspension') {
    if (partId === 'rally_lift' && HYPER_TRACK_CARS.has(spec.id)) return false;
    if ((partId === 'lowering_springs' || partId === 'track_coilovers') && HEAVY_UTILITY_CARS.has(spec.id)) {
      return partId === 'lowering_springs' && spec.id === 'tesla_cybertruck';
    }
  }
  if (category === 'tires') {
    if (partId === 'all_terrain' && HYPER_TRACK_CARS.has(spec.id)) return false;
    if (partId === 'semi_slick' && HEAVY_UTILITY_CARS.has(spec.id)) return false;
  }
  if (category === 'aero') {
    if (
      (partId === 'gt_carbon' || partId === 'time_attack' || partId === 'street_lip') &&
      (spec.id === 'fire_truck' || spec.id === 'ambulance' || spec.id === 'military_patrol')
    ) {
      return false;
    }
  }
  if (category === 'chassis') {
    if (partId === 'carbon_strip' && (spec.id === 'fire_truck' || spec.id === 'military_patrol')) {
      return false;
    }
  }
  return true;
}

export function getPartCategoryMap(category: TuningCategoryKey): Record<string, PartDefinition> {
  switch (category) {
    case 'induction':
      return INDUCTION_PARTS;
    case 'exhaust':
      return EXHAUST_PARTS;
    case 'aero':
      return AERO_PARTS;
    case 'chassis':
      return CHASSIS_PARTS;
    case 'suspension':
      return SUSPENSION_PARTS;
    case 'tires':
      return TIRE_COMPOUNDS;
    case 'brakes':
      return BRAKE_KITS;
    case 'coolingNos':
      return COOLING_NOS_PARTS;
  }
}

export function getCompatiblePartsForCar(
  spec: CarSpec,
  category: TuningCategoryKey
): PartDefinition[] {
  const map = getPartCategoryMap(category);
  return Object.values(map).filter((p) => isPartCompatibleWithCar(spec, category, p.id));
}

export interface CarScaledPartMetrics {
  hpMult: number;
  boostBonusBar: number;
  massDeltaKg: number;
  aeroDragMult: number;
  dryGripMult: number;
  brakeMult: number;
  rollStiffnessMult: number;
  toughnessMult: number;
  gains: string[];
  tradeoffs: string[];
}

export function getCarScaledPartMetrics(spec: CarSpec, part: PartDefinition): CarScaledPartMetrics {
  // Car-specific headroom: heavily factory-boosted hypercars gain slightly smaller relative % than N/A / street cars,
  // while SUVs/trucks gain extra low-end roll/torque benefit from stiffening and supercharging.
  const factoryBoostHeadroom =
    spec.category === 'Tank'
      ? 0.55
      : spec.defaults.turbos >= 4 || spec.defaults.horsepower >= 1300
      ? 0.62
      : spec.defaults.turbos >= 2 || spec.defaults.horsepower >= 800
      ? 0.78
      : spec.defaults.turbos === 0
      ? 1.14
      : 1.0;

  let hpScale = 1.0;
  if (part.category === 'induction') {
    hpScale = factoryBoostHeadroom;
    if (part.id === 'supercharger' && (spec.category === 'SUV' || spec.category === 'Luxury SUV' || spec.category === '6x6 Truck' || spec.category === 'Sedan')) {
      hpScale *= 1.12;
    }
    if (part.id === 'quad_turbo' && spec.category === 'Hot Hatch') {
      hpScale *= 0.88;
    }
  } else if (part.category === 'exhaust') {
    hpScale = spec.defaults.turbos >= 2 ? 0.85 : 1.08;
  } else if (part.category === 'coolingNos') {
    hpScale = spec.defaults.turbos > 0 ? 1.15 : 0.85;
  }

  const massRatio = Math.max(0.72, Math.min(1.65, spec.mass / 1650));
  const cgRollScale =
    spec.category === 'SUV' || spec.category === 'Luxury SUV' || spec.category === '6x6 Truck' || spec.category === 'Electric Truck'
      ? 1.28
      : spec.category === 'Hypercar' || spec.category === 'Supercar'
      ? 0.84
      : 1.0;

  const hpMult = 1 + (part.hpMult - 1) * hpScale;
  const boostBonusBar = part.boostBonusBar * (spec.isElectric ? 0 : Math.min(1.15, factoryBoostHeadroom));
  const massDeltaKg = Math.round(part.massDeltaKg * massRatio);
  const aeroDragMult = 1 + (part.aeroDragMult - 1) * (spec.aeroDrag <= 0.28 ? 1.12 : 0.92);
  const dryGripMult = 1 + (part.dryGripMult - 1) * (spec.category === 'Hypercar' || spec.category === 'Supercar' ? 0.88 : 1.08);
  const brakeMult = 1 + (part.brakeMult - 1) * (spec.mass > 2100 ? 1.12 : 1.0);
  const rollStiffnessMult = 1 + (part.rollStiffnessMult - 1) * cgRollScale;
  const toughnessMult = part.toughnessMult;

  const gains = [...part.gains];
  if (hpMult > 1.005) {
    const pct = Math.round((hpMult - 1) * 100);
    const estHp = Math.round(spec.defaults.horsepower * hpMult);
    gains[0] = `+${pct}% HP for ${spec.name} (~${estHp} HP)`;
  } else if (rollStiffnessMult > 1.02 && (part.category === 'suspension' || part.category === 'chassis')) {
    gains.push(`+${Math.round((rollStiffnessMult - 1) * 100)}% ${spec.category} Roll Control`);
  }
  const tradeoffs = [...part.tradeoffs];
  if (massDeltaKg !== 0 && Math.abs(massDeltaKg - part.massDeltaKg) >= 3) {
    tradeoffs.push(`Chassis mass ${massDeltaKg > 0 ? `+${massDeltaKg}` : massDeltaKg} kg`);
  }

  return {
    hpMult,
    boostBonusBar,
    massDeltaKg,
    aeroDragMult,
    dryGripMult,
    brakeMult,
    rollStiffnessMult,
    toughnessMult,
    gains,
    tradeoffs,
  };
}

export function resolveTuningParts(tuning?: Partial<TuningState> | null): ResolvedParts {
  return {
    induction: tuning?.inductionPart || 'stock',
    exhaust: tuning?.exhaustPart || 'stock',
    aero: tuning?.aeroPart || 'stock',
    chassis: tuning?.chassisPart || 'stock',
    suspension: tuning?.suspensionPart || 'stock',
    tires: tuning?.tireCompound || 'stock',
    brakes: tuning?.brakeKit || 'stock',
    coolingNos: tuning?.coolingNosPart || 'stock',
  };
}

export function allPartsStock(parts: ResolvedParts): boolean {
  return (
    parts.induction === 'stock' &&
    parts.exhaust === 'stock' &&
    parts.aero === 'stock' &&
    parts.chassis === 'stock' &&
    parts.suspension === 'stock' &&
    parts.tires === 'stock' &&
    parts.brakes === 'stock' &&
    parts.coolingNos === 'stock'
  );
}

export function computeDerivedTuningStats(
  spec: CarSpec,
  tuning: Partial<TuningState>
): DerivedTuningStats {
  const rawParts = resolveTuningParts(tuning);
  const parts: ResolvedParts = {
    induction: isPartCompatibleWithCar(spec, 'induction', rawParts.induction) ? rawParts.induction : 'stock',
    exhaust: isPartCompatibleWithCar(spec, 'exhaust', rawParts.exhaust) ? rawParts.exhaust : 'stock',
    aero: isPartCompatibleWithCar(spec, 'aero', rawParts.aero) ? rawParts.aero : 'stock',
    chassis: isPartCompatibleWithCar(spec, 'chassis', rawParts.chassis) ? rawParts.chassis : 'stock',
    suspension: isPartCompatibleWithCar(spec, 'suspension', rawParts.suspension) ? rawParts.suspension : 'stock',
    tires: isPartCompatibleWithCar(spec, 'tires', rawParts.tires) ? rawParts.tires : 'stock',
    brakes: isPartCompatibleWithCar(spec, 'brakes', rawParts.brakes) ? rawParts.brakes : 'stock',
    coolingNos: isPartCompatibleWithCar(spec, 'coolingNos', rawParts.coolingNos) ? rawParts.coolingNos : 'stock',
  };

  const pInd = INDUCTION_PARTS[parts.induction] || INDUCTION_PARTS.stock;
  const pExh = EXHAUST_PARTS[parts.exhaust] || EXHAUST_PARTS.stock;
  const pAero = AERO_PARTS[parts.aero] || AERO_PARTS.stock;
  const pChas = CHASSIS_PARTS[parts.chassis] || CHASSIS_PARTS.stock;
  const pSusp = SUSPENSION_PARTS[parts.suspension] || SUSPENSION_PARTS.stock;
  const pTire = TIRE_COMPOUNDS[parts.tires] || TIRE_COMPOUNDS.stock;
  const pBrk = BRAKE_KITS[parts.brakes] || BRAKE_KITS.stock;
  const pCool = COOLING_NOS_PARTS[parts.coolingNos] || COOLING_NOS_PARTS.stock;

  const list = [pInd, pExh, pAero, pChas, pSusp, pTire, pBrk, pCool];
  const isAllStock = allPartsStock(parts);

  const baseHp = isAllStock && typeof tuning.horsepower === 'number' ? tuning.horsepower : spec.defaults.horsepower;
  const baseTurbos = isAllStock && typeof tuning.turbos === 'number' ? tuning.turbos : spec.defaults.turbos;
  const baseBoost = isAllStock && typeof tuning.maxBoost === 'number' ? tuning.maxBoost : spec.defaults.maxBoost;
  const baseGrip = isAllStock && typeof tuning.tireGrip === 'number' ? tuning.tireGrip : spec.defaults.tireGrip;
  const baseBrake = isAllStock && typeof tuning.brakeForce === 'number' ? tuning.brakeForce : spec.defaults.brakeForce;
  const baseRide = isAllStock && typeof tuning.rideHeight === 'number' ? tuning.rideHeight : spec.defaults.rideHeight;

  let hpMult = 1;
  let boostAdd = 0;
  let massDelta = 0;
  let massScale = 1;
  let toughnessMult = 1;
  let aeroDragMult = 1;
  let downforceBonusG = 0;
  let dryGripMult = 1;
  let wetGripMult = 1;
  let snowGripMult = 1;
  let offroadGripMult = 1;
  let brakeMult = 1;
  let rideDelta = 0;
  let rollStiffnessMult = 1;
  let fuelBurnMult = 1;
  let thermalLoadMult = 1;
  let turboSpoolMult = 1;
  let nosPowerMult = 1;
  let nosCapacityMult = 1;
  let armorBulletShield = 0;

  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const scaled = getCarScaledPartMetrics(spec, p);
    hpMult *= scaled.hpMult;
    boostAdd += scaled.boostBonusBar;
    massDelta += scaled.massDeltaKg;
    massScale *= p.massScale;
    toughnessMult *= scaled.toughnessMult;
    aeroDragMult *= scaled.aeroDragMult;
    downforceBonusG += p.downforceBonusG;
    dryGripMult *= scaled.dryGripMult;
    wetGripMult *= p.wetGripMult;
    snowGripMult *= p.snowGripMult;
    offroadGripMult *= p.offroadGripMult;
    brakeMult *= scaled.brakeMult;
    rideDelta += p.rideHeightDelta;
    rollStiffnessMult *= scaled.rollStiffnessMult;
    fuelBurnMult *= p.fuelBurnMult;
    thermalLoadMult *= p.thermalLoadMult;
    turboSpoolMult *= p.turboSpoolMult;
    nosPowerMult *= p.nosPowerMult;
    nosCapacityMult *= p.nosCapacityMult;
    armorBulletShield = Math.max(armorBulletShield, p.armorBulletShield);
  }

  const turbos = spec.isElectric
    ? 0
    : pInd.turbosOverride !== null
    ? pInd.turbosOverride
    : baseTurbos;
  const horsepower = Math.round(Math.min(2600, Math.max(85, baseHp * hpMult)));
  const maxBoost =
    turbos > 0 ? Number(Math.min(4.2, Math.max(0.4, baseBoost + boostAdd)).toFixed(2)) : 0;
  const totalMassKg = Math.round(Math.max(780, spec.mass * massScale + massDelta));
  const torqueNm = Math.round(
    spec.torqueNm *
      (horsepower / Math.max(1, spec.defaults.horsepower)) *
      (1 + Math.max(0, maxBoost - spec.defaults.maxBoost) * 0.08)
  );
  const tireGrip = Number((baseGrip * dryGripMult).toFixed(3));
  const wetTireGrip = Number((baseGrip * wetGripMult).toFixed(3));
  const snowTireGrip = Number((baseGrip * snowGripMult).toFixed(3));
  const offroadTireGrip = Number((baseGrip * offroadGripMult).toFixed(3));
  const brakeForce = Math.round(Math.min(165, Math.max(45, baseBrake * brakeMult)));
  const minClearanceFloor = Math.max(-spec.suspensionDefaults.minRideClearance * 0.6, -0.055);
  const rideHeight = Number(Math.max(minClearanceFloor, Math.min(0.14, baseRide + rideDelta)).toFixed(3));

  const suspStiffnessMult = Number(
    Math.max(0.5, Math.min(1.8, tuning.suspStiffness ?? spec.defaults.suspStiffness ?? 1.0)).toFixed(2)
  );
  const suspDampingMult = Number(
    Math.max(0.5, Math.min(1.8, tuning.suspDamping ?? spec.defaults.suspDamping ?? 1.0)).toFixed(2)
  );
  const suspTravelMult = Number(
    Math.max(0.5, Math.min(1.8, tuning.suspTravel ?? spec.defaults.suspTravel ?? 1.0)).toFixed(2)
  );
  const effectiveSuspStiffness = spec.suspensionDefaults.stiffness * suspStiffnessMult * rollStiffnessMult;
  const effectiveSuspDamping = spec.suspensionDefaults.damping * suspDampingMult;
  const effectiveSuspTravelM = spec.suspensionDefaults.travelM * suspTravelMult;
  const effectiveAntiRoll = spec.suspensionDefaults.antiRoll * suspStiffnessMult * rollStiffnessMult;

  const powerToWeightHpPerTon = Number(((horsepower * 1000) / Math.max(600, totalMassKg)).toFixed(1));
  const stockPeakHp = spec.defaults.horsepower * (1 + (spec.defaults.turbos > 0 ? spec.defaults.maxBoost * 0.11 : 0));
  const peakHpWithBoost = horsepower * (1 + (turbos > 0 ? maxBoost * 0.11 : 0));
  const tractionFactor = Math.min(1.38, Math.max(0.75, tireGrip / 1.18));
  const rawZeroSixty = (totalMassKg / Math.max(90, peakHpWithBoost)) * 1.14 / Math.sqrt(tractionFactor);
  const estZeroToSixtySec = Number(Math.max(1.5, Math.min(14.5, rawZeroSixty)).toFixed(2));

  // Calibrate aero drag constant directly against real-world stockVmaxMph so untuned cars match realistic Vmax
  const stockVmaxMps = Math.max(12, spec.stockVmaxMph * 0.44704);
  const stockDriveAtVmax = (stockPeakHp * 745.7) / (spec.mass * Math.max(12, stockVmaxMps + 12));
  const netStockAeroAccel = Math.max(0.08, stockDriveAtVmax - 0.42);
  const calibratedBaseAeroK = (netStockAeroAccel * spec.mass) / (stockVmaxMps * stockVmaxMps);
  const calibratedAeroK = calibratedBaseAeroK * aeroDragMult;

  const hpRatio = peakHpWithBoost / Math.max(50, stockPeakHp);
  const estTopSpeedMph = Math.round(
    Math.max(40, Math.min(340, spec.stockVmaxMph * Math.cbrt(hpRatio / Math.max(0.55, aeroDragMult))))
  );

  return {
    parts,
    horsepower,
    torqueNm,
    turbos,
    maxBoost,
    tireGrip,
    wetTireGrip,
    snowTireGrip,
    offroadTireGrip,
    brakeForce,
    rideHeight,
    suspStiffnessMult,
    suspDampingMult,
    suspTravelMult,
    effectiveSuspStiffness,
    effectiveSuspDamping,
    effectiveSuspTravelM,
    effectiveAntiRoll,
    calibratedAeroK,
    totalMassKg,
    toughnessMult,
    aeroDragMult,
    downforceBonusG,
    rollStiffnessMult,
    fuelBurnMult,
    thermalLoadMult,
    turboSpoolMult,
    nosPowerMult,
    nosCapacityMult,
    armorBulletShield,
    powerToWeightHpPerTon,
    estZeroToSixtySec,
    estTopSpeedMph,
  };
}

export function applyPartSelection(
  spec: CarSpec,
  current: TuningState,
  category: TuningCategoryKey,
  partId: string
): TuningState {
  if (!isPartCompatibleWithCar(spec, category, partId)) {
    return current;
  }
  const next: TuningState = { ...current, carId: spec.id };
  if (category === 'induction') next.inductionPart = partId as InductionPartId;
  else if (category === 'exhaust') next.exhaustPart = partId as ExhaustPartId;
  else if (category === 'aero') next.aeroPart = partId as AeroPartId;
  else if (category === 'chassis') next.chassisPart = partId as ChassisPartId;
  else if (category === 'suspension') next.suspensionPart = partId as SuspensionPartId;
  else if (category === 'tires') next.tireCompound = partId as TireCompoundId;
  else if (category === 'brakes') next.brakeKit = partId as BrakeKitId;
  else if (category === 'coolingNos') next.coolingNosPart = partId as CoolingNosPartId;

  const derived = computeDerivedTuningStats(spec, next);
  next.horsepower = derived.horsepower;
  next.turbos = derived.turbos;
  next.maxBoost = derived.maxBoost;
  next.tireGrip = derived.tireGrip;
  next.brakeForce = derived.brakeForce;
  next.rideHeight = derived.rideHeight;
  next.suspStiffness = derived.suspStiffnessMult;
  next.suspDamping = derived.suspDampingMult;
  next.suspTravel = derived.suspTravelMult;
  return next;
}

export function computeEffectiveWeatherTireMultiplier(
  weather: WeatherMode,
  surface: 'asphalt' | 'grass' | 'dirt',
  derived: DerivedTuningStats
): number {
  const wCfg = WEATHER_CONFIGS[weather] || WEATHER_CONFIGS.clear;
  const safeDry = Math.max(0.5, derived.tireGrip);
  if (surface === 'grass' || surface === 'dirt') {
    const offRatio = derived.offroadTireGrip / safeDry;
    const snowPenalty =
      weather === 'blizzard'
        ? 0.62
        : weather === 'snow'
        ? 0.72
        : weather === 'hail'
        ? 0.78
        : weather === 'storm'
        ? 0.84
        : weather === 'dust_storm'
        ? 0.88
        : 1.0;
    return offRatio * snowPenalty;
  }

  let tireSurfaceMult = 1.0;
  if (wCfg.gripSnowMult > 0) {
    const snowRatio = derived.snowTireGrip / safeDry;
    tireSurfaceMult *= 1 - wCfg.gripSnowMult + wCfg.gripSnowMult * snowRatio;
  }
  if (wCfg.gripWetMult > 0) {
    const wetRatio = derived.wetTireGrip / safeDry;
    const wetWeight = wCfg.gripSnowMult > 0 ? wCfg.gripWetMult * 0.45 : wCfg.gripWetMult;
    tireSurfaceMult *= 1 - wetWeight + wetWeight * wetRatio;
  }
  if (wCfg.gripDustMult > 0) {
    const gritRatio = derived.offroadTireGrip / safeDry;
    tireSurfaceMult *= 1 - wCfg.gripDustMult + wCfg.gripDustMult * gritRatio;
  }
  return wCfg.gripAsphalt * tireSurfaceMult;
}
