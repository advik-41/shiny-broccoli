# Open-World Driving Overhaul: Mixed City/Suburb/Airport Expansion, Armored Patrol & Tank Soft-Body, Emergency AI & Unified Physics

This revised plan expands the empty outer ring toward the Beltway with a balanced mix of **outer city districts, expanded suburban neighborhoods, and a full Airport complex** (ready for future planes), gives Fort Apex guards their own **Armored Patrol Cars** distinct from the tank, enables **full soft-body physics on both Guard Armored Cars and the M1X Apex Tank**, and retains all regular-traffic Emergency vs. Non-Emergency AI rules, unified CPU physics, stacked mechanical failure alerts, screenshot bug fixes, and cockpit/on-foot upgrades.

---

### User Review & Critical Decisions

> [!IMPORTANT] All Phase 1 answers and both revision rounds have been integrated below. Review the updated architecture and click **Proceed** to start implementation.

- **Confirmed Decision 1 — Mechanical Failure Triggers**: Faults (`oilLevel`, `coolantLevel`/`engineTemp`, `axleHealth`, `steering`, `brakes`, `transmission`) accumulate from **both collision impacts and sustained high-RPM redline driving**.
- **Confirmed Decision 2 — Critical Failure Escalation**: Oil starvation and coolant loss cause **progressive power loss, visible engine-bay smoke/steam, and eventual thermal/seizure breakdown** until repaired.
- **Confirmed Decision 3 — Mixed Outer-Ring Expansion (City + Suburbs + Airport)**: Keep the Beltway at its full outer perimeter while replacing empty outer terrain with **part outer city blocks/avenues, part curved suburban neighborhoods, and a dedicated Airport complex** (runways, taxiways, terminal, ATC tower, and hangars built to support flyable planes later).
- **Confirmed Decision 4 — Mechanical Alert Presentation**: Active failures appear at the **top-center of the screen as stacked compact alert pills with live status** (severity level, percentage/temperature reading, and physics impact).
- **Revision Addition 1 — Emergency vs. Non-Emergency AI & Civilian Pull-Over**: Police cruisers, Fire Engines, and Ambulances **spawn and circulate directly inside regular traffic** with explicit **Non-Emergency** vs. **Emergency** states. Without an emergency, sirens stay off and responders strictly obey signals, lanes, and single-file queues with zero right to overtake or push through civilians; during an emergency, sirens/strobes activate and civilian traffic pulls over to the right shoulder for Police, Ambulances, and Fire Engines alike.
- **Revision Addition 2 — Guard Armored Patrol Cars & Tank Soft-Body Physics**: Fort Apex patrol guards drive dedicated **Armored Patrol Cars** visibly and spec-wise distinct from the `M1X Apex Tank`, with full revised physics and soft-body deformation. The **M1X Apex Tank also uses full soft-body physics and deformable armor bodywork** (scaled by heavy armor toughness) while remaining non-spawnable from inventory (`Fort Apex Base Only`).

---

### 1. Overview & Core Concept

- **What It Does**: Unifies player, civilian, emergency, and military vehicle physics while fixing all visual, navigation, and world-density gaps:
  1. **Mixed City, Suburb & Airport Outer Ring**: Eliminates empty outer grass around the Beltway by filling perimeter quadrants with extended outer city commercial avenues, dense curved suburban cul-de-sac neighborhoods with more houses, Fort Apex Military Base, and **Apex International Airport** (runway, parallel taxiway, tarmac aprons, terminal concourse, ATC control tower, and hangars ready for future aircraft).
  2. **Armored Patrol Cars & Tank Soft-Body Physics**: Introduces a distinct Military Guard Armored Patrol Car for Fort Apex perimeter security, equips **every CPU vehicle** (civilian, Police, Ambulance, Fire, Guard Armored Car) and the **M1X Apex Tank** with real soft-body vertex crumpling, detachable armor/panels, and revised chassis physics.
  3. **Regular-Traffic Emergency Spawning & Mode Switching**: Police Cruisers, Ambulances, and Fire Engines circulate naturally in everyday traffic—obeying signals and staying single-file with sirens off when patrolling, switching cleanly into Emergency mode on pursuit/dispatch, and prompting right-shoulder civilian pull-over across all three services.
  4. **Unified Physics, Mechanical Wear & Infrastructure Fixes**: Applies ride-height kerb physics, per-car `toughness`, and dual-source mechanical wear with stacked top-center HUD alert pills; fixes Beltway rounded-corner dropouts, slip-ramp seams, world/minimap road completeness, single-file traffic stacking, signal lens visibility, door paint normals, cockpit view, and walking jump.
- **Target Audience / Persona**: Open-world driving, tuning, and physics sandbox players looking for a dense, living city-to-airport-to-highway map where every vehicle obeys believable rules of the road and physical consequence.
- **Key Value**: Every car, emergency truck, armored guard vehicle, and tank shares real soft-body physics and authentic traffic rules across a rich, seamlessly mapped world.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **City-to-Airport-to-Beltway Driving & Navigation**: Opening the World Map or checking the GPS Minimap now reveals all Beltway connector avenues, Under-Highway Roundabouts, curved Slip Ramps, outer City avenues, curved Suburb streets, Fort Apex Military Base, and the **Apex International Airport** runway & taxiway layout. Smooth rounded-corner Beltway decks and tangent flush slip ramps remove corner gaps and edge bumps.
  2. **Mixed Traffic & Emergency Right-of-Way**: Players encounter Police, Ambulances, Fire Engines, and civilian traffic moving cleanly in single-file lanes without side-by-side stacking. Patrol cruisers and non-dispatched trucks stop at vivid, emissive Red/Yellow/Green traffic signals like everyone else; once sirens ignite for an emergency, nearby cars smoothly pull onto the right shoulder to yield.
  3. **Mechanical Wear & Stacked Top-Screen Alerts**: Sustained redlining or heavy crashes trigger real-time faults displayed at top-center as stacked compact alert pills (`LOW OIL · 24% · -30% PWR`, `COOLANT LOSS · 121°C · STEAM`, `AXLE FL BENT · PULL LEFT`, `BRAKE FADE · -38% STOP`). Critical oil or coolant loss escalates through progressive power drop and engine-bay smoke/steam to full breakdown; `[R]` or Fuel Station bays restore fluids and bodywork.
  4. **Fort Apex Breach, Armored Patrols & Tank Soft-Body**: Entering the outer Military sector draws attention from patrolling **Armored Guard Patrol Cars** (visually distinct from tanks with tactical bullbars, armored cabins, roof strobes, and high-clearance tires). Breaching Fort Apex triggers a Police radio alert. Stealing the parked `M1X Apex Tank` (locked from Garage spawning) now delivers authentic heavy soft-body hull/skirt/turret deformation and mechanical stress on high-energy collisions.
  5. **1st-Person Cockpit & On-Foot Jumping**: Cycling camera (`[C]`) enters `1st Person` inside the driver seat looking past the active steering wheel, glowing cluster gauges, and windshield; exiting (`[F]`) allows `Space` jumping over kerbs and barriers.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: High-contrast tactical dark-slate driving HUD (`rgba(2, 6, 23, 0.92)`, zero backdrop blur for steady WebGL frame pacing) paired with crisp PBR urban, suburban, aviation tarmac, highway concrete, and military environments.
  - *Color & Semantic Contrast*: Neutral slate HUD framing paired with icon + label + tabular numeric readouts for warning amber (`#f59e0b`), critical crimson (`#ef4444`), GPS cyan (`#38bdf8`), aviation runway amber/white markings, and Fort Apex olive armor (`#6b7c59`).
  - *Typography*: Clean geometric sans controls paired with `tabular-nums` monospace readouts for MPH, RPM, coolant °C, oil %, and pursuit range so stacked live alert pills remain jitter-free.

- **Interactive Feedback & Motion**:
  - Top-center failure pills enter and exit with subtle `<= 180ms` opacity/slide transitions and non-pulsing severity badges.
  - All civilian, emergency, guard armored cars, and the tank visibly dent, lean on suspension, lose parts/wheels on severe hits, and emit hood smoke/steam when critically worn.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Balanced Outer-Ring Zoning (City + Suburbs + Airport) Inside Beltway**
  - *Chosen Approach*: Keep the Beltway at its full outer perimeter while dedicating one outer quadrant/sector to **Apex International Airport** (runway, taxiway, terminal, ATC tower, hangars, and approach road), extending **outer City blocks/avenues** seamlessly beyond downtown boundaries on select axes, and filling remaining quadrants with **curved Suburban loops and varied claimable residences** alongside Fort Apex Military Base.
  - *Why*: Eliminates empty perimeter grass while delivering urban continuity, residential depth, and a structured aviation hub ready for future flyable aircraft without shrinking highway space.
  - *Alternatives Considered*: Expanding only suburbs across all quadrants (misses urban transition and future-ready airport infrastructure).

- **Decision 2 — Distinct Guard Armored Patrol Cars + Tank Soft-Body Integration**
  - *Chosen Approach*: Build a dedicated **Military Guard Armored Patrol Car** chassis/rig separate from the M1X Apex Tank, wired into the shared `SoftBodyPhysics` and `SoftBodyMeshDeformer` pipeline. Simultaneously enable `isBodywork` deformable vertex meshes, directional crush compensation, and high-toughness mechanical wear on the **M1X Apex Tank** itself (removing tank exclusions from bodywork deformation while preserving appropriate heavy armor `toughness`).
  - *Why*: Differentiates perimeter patrol units from stolen main battle tanks while fulfilling full soft-body physics across both military vehicle classes.
  - *Alternatives Considered*: Reusing tank hulls for guards or keeping the tank rigidly invulnerable (blurs role identity and leaves tank crashes lifeless).

- **Decision 3 — Regular-Traffic Emergency Pool & Mode State Machine**
  - *Chosen Approach*: Keep Police Cruisers, Ambulances, and Fire Engines spawned continuously in regular traffic in `routine` (Non-Emergency) mode by default, promoting healthy nearby units to `emergency` mode only for active pursuits or crash cordons, and broadcasting a unified siren-yield signal exclusively when `emergencyActive` is true.
  - *Why*: Ensures emergency vehicles behave as lawful traffic citizens until dispatched, yield properly in queues, trigger clean civilian right-shoulder pull-overs during emergencies, and participate in the same soft-body & physics simulation at all times.

- **Decision 4 — Shared Revised Physics Core & Dual-Source Mechanical Wear**
  - *Chosen Approach*: Run the revised vehicle physics (ride-height kerb impact/flip balance, per-car `toughness`, `crumpleZones`, acceleration/aero drag, pitch/roll suspension, and crash + redline wear for oil/coolant/axles/brakes/transmission) consistently across both the player car and every CPU vehicle (civilian, Police, EMS, Fire, Military Patrol).
  - *Why*: Prevents artificial rail-guided CPU behavior and creates cohesive multi-vehicle physics and failure consequences.

- **Decision 5 — Rounded-Corner Beltway Deck, Flush Slip Ramps, Signal Visibility & Door Normals**
  - *Chosen Approach*: Compute Beltway elevation strictly from radial distance to the rounded-rectangle deck centerline, align slip ramps tangentially to roundabout outer edges without vertical side skirts, enforce single-file longitudinal lane queueing and single-lane crash cordons, brighten emissive Traffic Signal lenses/visors, lock `apex_tank` from Garage spawning, and eliminate overlapping hull faces behind lofted door panels so door paint and normals match adjacent fenders.

---

### 4. Technical Architecture & Data Strategy

- **Architecture & Component Diagram**:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       React UI & Telemetry Overlay                      │
│  ┌──────────────────────────┐  ┌──────────────────────────────────────┐ │
│  │ Top-Center Alert Stack   │  │ Garage & World Map Modal             │ │
│  │ • Stacked Failure Pills  │  │ • Per-Car Toughness & Specs          │ │
│  │   (Oil/Coolant/Axle/Brk) │  │ • Tank "Fort Apex Base Only" Lock    │ │
│  │ • Police Pursuit Banner  │  │ • City, Suburbs, Airport & Beltway   │ │
│  └────────────▲─────────────┘  └───────────────────▲──────────────────┘ │
└───────────────┼────────────────────────────────────┼────────────────────┘
                │ HudSnapshot                        │ Commands & Selection
┌───────────────┴────────────────────────────────────┴────────────────────┐
│                    Game Engine Coordinator & Render Loop                │
│  • 1st-Person Cockpit Cam + Chase / Far / Hood / Orbit Cameras          │
│  • Minimap & World Map Canvas (Connectors, Roundabouts, Ramps, Airport) │
│  • Hood Steam / Oil Smoke Emitters & High-Vis Traffic Signal Lenses     │
├──────────────────────┬──────────────────────────┬───────────────────────┤
│ Unified Physics      │ Traffic, Emergency &     │ World Geometry & Nav  │
│ & Soft-Body Core     │ Military AI Subsystem    │                       │
│                      │                          │                       │
│ • Shared Revised     │ • Live Traffic Pool:     │ • Rounded-Corner      │
│   Chassis, Kerb &    │   Civilian, Police, EMS, │   Beltway & Flush     │
│   Rollover Dynamics  │   Fire, Armored Patrol   │   Tangent Slip Ramps  │
│ • Full Soft-Body on  │ • Emergency vs Routine   │ • Outer City Avenues, │
│   Cars, Trucks,      │   AI Mode Switching      │   Expanded Suburbs &  │
│   Armored Patrol &   │ • Unified Right-Shoulder │   Apex Airport Sector │
│   M1X Apex Tank      │   Civilian Pull-Over     │ • Detailed Fort Apex  │
│ • Redline + Crash    │ • Single-File Queues &   │   Perimeter + Signals │
│   Mechanical Alerts  │   Left-Bypass Cordons    │ • On-Foot Jump        │
└──────────────────────┴──────────────────────────┴───────────────────────┘
```

- **Data Model & State**:
  - **Vehicle Specs & Categories (`CarSpec`)**: Defines per-car `toughness`, `spawnable` (`false` for `apex_tank`), aero/CG/suspension parameters, and full soft-body dimensions for player/civilian cars, `Police Cruiser`, `Ambulance`, `Fire Engine`, `Military Armored Patrol`, and `M1X Apex Tank`.
  - **Mechanical Subsystem & Alert Feed (`MechHealth` + `MechanicalFailureAlert[]`)**: Tracks `oilLevel`, `coolantLevel`, `engineTemp`, `axleFL/FR/RL/RR`, `steering`, `brakes`, `transmission`, progressive `powerMultiplier`, `topSpeedCapMultiplier`, `brakeMultiplier`, `smokeKind`, `brokenDown`, and structured top-center alert badges (`warning` / `critical`).
  - **Outer-Ring Zoning & Navigation Graph**: Holds road segments, intersections, Under-Highway Roundabouts, tangent Slip Ramps, outer City avenues, curved Suburb loops, Fort Apex Military perimeter, and Apex International Airport runway/taxiway/apron metadata (isolated cleanly from terrain hills and road intersections).
  - **Emergency, Traffic & Guard Agent State**: Every Police, Ambulance, Fire, and Military Armored Patrol unit carries revised dynamic physics + `SoftBodyPhysics` state alongside `emergencyActive` (toggling siren emission, lightbars, traffic-law obedience vs. priority response, and civilian pull-over).

- **Interactive Component & State Mapping**:
  1. **Outer-Ring World & Map Rendering**: Beltway corner elevation, flush slip ramps, outer City blocks, curved Suburb neighborhoods, Fort Apex enhancements, and Airport complex render in 3D and synchronize onto both Minimap and World Map canvases.
  2. **Unified Soft-Body & Mechanical Degradation Loop**: Player, civilian, emergency, Armored Patrol, and M1X Apex Tank rigs route impact vectors and redline wear into `SoftBodyPhysics` + `SoftBodyMeshDeformer`, updating vertex deformation, detachable panels, power/coolant/oil performance, smoke particles, and stacked top-center HUD alert pills.
  3. **Emergency Mode & Military Breach Flow**: Routine responders obey signals and queue strictly single-file behind civilians; emergencies flip on sirens across Police/Ambulance/Fire and trigger smooth civilian right-shoulder pull-overs; Military Guard Armored Patrols watch Fort Apex perimeters and radio Metro Police immediately on breach.
  4. **Cockpit Camera, Door Alignment & Walking Jump**: Camera `[C]` switches cleanly into `1st Person` cockpit inside the driver seat behind active steering and gauges; lofted door panels align smoothly with adjacent fenders; `[F]` + `Space` supports responsive grounded jumping on foot.
