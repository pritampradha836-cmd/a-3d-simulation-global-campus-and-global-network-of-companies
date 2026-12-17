import * as THREE from 'three';
import { createTowerFacadeTexture } from './proceduralTextures.ts';

/**
 * 6-part composite beacon for MNC HQs and Global Logistics Hubs on the 3D Globe.
 * Bottom-center pivoted at y = 0 so it sits flush along the sphere surface normal.
 */
export function createGlobeHubBeacon(
  primaryHex: string,
  accentHex: string,
  isPort: boolean,
): { group: THREE.Group; ring: THREE.Mesh; core: THREE.Mesh; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.28,
  });
  const collarMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
    clearcoat: 0.6,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.4,
  });

  // 1. Chamfered base plinth (LatheGeometry)
  const plinthPoints = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.085, 0),
    new THREE.Vector2(0.075, 0.025),
    new THREE.Vector2(0.055, 0.032),
    new THREE.Vector2(0, 0.032),
  ];
  const plinth = new THREE.Mesh(new THREE.LatheGeometry(plinthPoints, 16), plinthMat);
  group.add(plinth);

  // 2. Machined metallic collar ring
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.018, 16), collarMat);
  collar.position.y = 0.041;
  group.add(collar);

  // 3. Tapered spire mast
  const mastHeight = isPort ? 0.14 : 0.21;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.028, mastHeight, 12), collarMat);
  mast.position.y = 0.05 + mastHeight / 2;
  group.add(mast);

  // 4. Illuminated status core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(isPort ? 0.034 : 0.044, 0), accentMat);
  core.position.y = 0.05 + mastHeight + 0.04;
  group.add(core);

  // 5. Orbital telemetry halo ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.007, 8, 28), accentMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.065;
  group.add(ring);

  // 6. Invisible raycast proxy cylinder on Layer 1 for crisp picking
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.38, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.19;
  hitProxy.layers.set(1);
  group.add(hitProxy);

  return { group, ring, core, hitProxy };
}

/**
 * 9-part composite Corporate HQ Campus Tower, pivoted bottom-center at y = 0.
 */
export function createCorporateCampusBuilding(
  primaryHex: string,
  accentHex: string,
  maxAnisotropy: number,
): { group: THREE.Group; beacon: THREE.Mesh; dispose: () => void } {
  const group = new THREE.Group();
  const facadeTex = createTowerFacadeTexture(primaryHex, accentHex, maxAnisotropy);

  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.15,
  });
  const mullionMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.22,
    metalness: 0.88,
    anisotropy: 0.7,
  });
  const glassFacadeMat = new THREE.MeshPhysicalMaterial({
    map: facadeTex,
    roughness: 0.18,
    metalness: 0.65,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const brandGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.35,
  });
  const solarMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.14,
    metalness: 0.82,
    clearcoat: 1.0,
  });

  // 1. Beveled granite podium base (ExtrudeGeometry)
  const podiumShape = new THREE.Shape();
  podiumShape.moveTo(-4.8, -3.6);
  podiumShape.lineTo(4.8, -3.6);
  podiumShape.lineTo(4.8, 3.6);
  podiumShape.lineTo(-4.8, 3.6);
  podiumShape.closePath();

  const podiumGeo = new THREE.ExtrudeGeometry(podiumShape, {
    depth: 1.5,
    bevelEnabled: true,
    bevelThickness: 0.15,
    bevelSize: 0.15,
    bevelSegments: 2,
  });
  podiumGeo.rotateX(-Math.PI / 2);
  const podium = new THREE.Mesh(podiumGeo, graniteMat);
  podium.position.y = 0;
  podium.castShadow = true;
  podium.receiveShadow = true;
  group.add(podium);

  // 2. Recessed lobby glass atrium
  const lobby = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.3, 5.4), glassFacadeMat);
  lobby.position.y = 0.75;
  group.add(lobby);

  // 3. Entrance canopy overhang facing road (+Z)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 2.2), mullionMat);
  canopy.position.set(0, 1.65, 4.3);
  canopy.castShadow = true;
  group.add(canopy);

  // Canopy illuminated brand trim
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(4.46, 0.08, 2.24), brandGlowMat);
  canopyTrim.position.set(0, 1.78, 4.3);
  group.add(canopyTrim);

  // 4. Primary curtain-wall tower shaft
  const tower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 10.5, 5.2), glassFacadeMat);
  tower.position.y = 1.6 + 5.25;
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  // 5. Four anodized aluminum vertical corner mullions
  const mullionGeo = new THREE.BoxGeometry(0.32, 10.7, 0.32);
  const corners: Array<[number, number]> = [
    [-3.4, -2.6],
    [3.4, -2.6],
    [-3.4, 2.6],
    [3.4, 2.6],
  ];
  for (const [cx, cz] of corners) {
    const m = new THREE.Mesh(mullionGeo, mullionMat);
    m.position.set(cx, 1.6 + 5.35, cz);
    m.castShadow = true;
    group.add(m);
  }

  // 6. Setback executive crown tier
  const crown = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 3.8), glassFacadeMat);
  crown.position.y = 12.1 + 1.6;
  crown.castShadow = true;
  group.add(crown);

  // 7. Crown illuminated brand belt
  const crownBelt = new THREE.Mesh(new THREE.BoxGeometry(5.32, 0.26, 3.92), brandGlowMat);
  crownBelt.position.y = 15.1;
  group.add(crownBelt);

  // 8. Mechanical penthouse + angled solar array
  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 2.2), graniteMat);
  penthouse.position.set(-0.7, 15.3 + 0.45, 0);
  penthouse.castShadow = true;
  group.add(penthouse);

  const solarPanel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 2.8), solarMat);
  solarPanel.position.set(1.4, 15.55, 0);
  solarPanel.rotation.z = -0.25;
  group.add(solarPanel);

  // 9. Rooftop spire & aviation telemetry beacon
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 2.4, 10), mullionMat);
  spire.position.set(-0.7, 16.2 + 1.2, 0);
  group.add(spire);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), brandGlowMat);
  beacon.position.set(-0.7, 18.6, 0);
  group.add(beacon);

  return {
    group,
    beacon,
    dispose: () => {
      facadeTex.dispose();
    },
  };
}

/**
 * 7-part composite Retail Storefront & Customer Fulfillment Plaza, pivoted at y = 0.
 */
export function createRetailStorefront(primaryHex: string, accentHex: string): THREE.Group {
  const group = new THREE.Group();

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x263147,
    roughness: 0.74,
    metalness: 0.18,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });
  const showroomMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(primaryHex),
    emissiveIntensity: 0.48,
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 1.0,
  });
  const brandAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.6,
    roughness: 0.35,
    metalness: 0.4,
  });

  // 1. Main masonry retail hall
  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.2, 6.2), shellMat);
  mainHall.position.y = 2.1;
  mainHall.castShadow = true;
  mainHall.receiveShadow = true;
  group.add(mainHall);

  // 2. Illuminated glass storefront windows facing road (-Z)
  const windows = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.5, 0.25), showroomMat);
  windows.position.set(-0.4, 1.35, -3.12);
  group.add(windows);

  // 3. Architectural cantilevered awning
  const awning = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.24, 1.8), metalMat);
  awning.position.set(-0.2, 3.2, -3.7);
  awning.castShadow = true;
  group.add(awning);

  // 4. Brand parapet fascia
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.48, 6.4), brandAccentMat);
  fascia.position.y = 4.35;
  group.add(fascia);

  // 5. Fulfillment loading dock bay on east side (+X)
  const dockBay = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 3.8), metalMat);
  dockBay.position.set(5.4, 1.4, 0.4);
  dockBay.castShadow = true;
  group.add(dockBay);

  // 6. Stacked cargo containers beside dock
  const containerMat1 = new THREE.MeshStandardMaterial({ color: new THREE.Color(primaryHex), roughness: 0.6, metalness: 0.45 });
  const containerMat2 = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6, metalness: 0.45 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 2.8), containerMat1);
  c1.position.set(7.6, 0.6, -1.2);
  c1.castShadow = true;
  group.add(c1);

  const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 2.8), containerMat2);
  c2.position.set(7.6, 1.8, -1.2);
  c2.castShadow = true;
  group.add(c2);

  // 7. Rooftop fulfillment HVAC / beacon dome
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.7, 16), metalMat);
  dome.position.set(-2.2, 4.9, 0.5);
  group.add(dome);

  return group;
}

/**
 * 8-part composite Logistics Delivery Truck, pivoted bottom-center at y = 0.
 */
export function createDeliveryTruck(primaryHex: string, accentHex: string): THREE.Group {
  const group = new THREE.Group();

  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.55 });
  const cabMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.35,
    clearcoat: 0.85,
  });
  const cargoMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.15 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88, metalness: 0.05 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x020617, roughness: 0.08, metalness: 0.9, clearcoat: 1 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 1.1,
  });

  // 1. Steel chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 1.35), chassisMat);
  chassis.position.y = 0.42;
  group.add(chassis);

  // 2. Cargo box
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.55, 1.48), cargoMat);
  cargo.position.set(-0.6, 1.3, 0);
  cargo.castShadow = true;
  group.add(cargo);

  // 3. Company accent livery stripe along cargo sides
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.28, 1.51), stripeMat);
  stripe.position.set(-0.6, 1.28, 0);
  group.add(stripe);

  // 4. Tractor cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.25, 1.36), cabMat);
  cab.position.set(1.45, 1.12, 0);
  cab.castShadow = true;
  group.add(cab);

  // 5. Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 1.22), glassMat);
  windshield.position.set(2.01, 1.32, 0);
  group.add(windshield);

  // 6 & 7. Twin LED headlights
  const hlLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.22), headlightMat);
  hlLeft.position.set(2.04, 0.68, -0.45);
  group.add(hlLeft);
  const hlRight = hlLeft.clone();
  hlRight.position.z = 0.45;
  group.add(hlRight);

  // 8. Four wheel assemblies (tire + hubcap)
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.24, 12);
  hubGeo.rotateX(Math.PI / 2);
  const wheelPositions: Array<[number, number]> = [
    [-1.4, -0.66],
    [-1.4, 0.66],
    [1.35, -0.66],
    [1.35, 0.66],
  ];
  for (const [wx, wz] of wheelPositions) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.32, wz);
    tire.castShadow = true;
    group.add(tire);
    const hub = new THREE.Mesh(hubGeo, cabMat);
    hub.position.set(wx, 0.32, wz);
    group.add(hub);
  }

  return group;
}

export interface ArticulatedCommuter {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

/**
 * 7-part articulated human commuter (Employee with briefcase going to HQ, or Customer with shopping bag at Retail Plaza).
 * Pivoted at y = 0 flush on pavement.
 */
export function createCommuterFigure(
  isEmployee: boolean,
  primaryHex: string,
  accentHex: string,
): ArticulatedCommuter {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b49a, roughness: 0.65, metalness: 0.05 });
  const trousersMat = new THREE.MeshStandardMaterial({ color: isEmployee ? 0x1e293b : 0x334155, roughness: 0.8 });
  const torsoMat = new THREE.MeshStandardMaterial({
    color: isEmployee ? new THREE.Color(primaryHex) : new THREE.Color(accentHex),
    roughness: 0.62,
    metalness: 0.1,
  });
  const bagMat = new THREE.MeshStandardMaterial({
    color: isEmployee ? 0x451a03 : 0xf59e0b,
    roughness: 0.45,
    metalness: isEmployee ? 0.35 : 0.1,
  });

  // Left & Right Legs pivoted at hip (y = 0.56)
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.38, 4, 8);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(0, 0.56, -0.09);
  const leftLegMesh = new THREE.Mesh(legGeo, trousersMat);
  leftLegMesh.position.y = -0.26;
  leftLegMesh.castShadow = true;
  leftLeg.add(leftLegMesh);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0, 0.56, 0.09);
  const rightLegMesh = new THREE.Mesh(legGeo, trousersMat);
  rightLegMesh.position.y = -0.26;
  rightLegMesh.castShadow = true;
  rightLeg.add(rightLegMesh);
  group.add(rightLeg);

  // Torso jacket
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.34, 4, 10), torsoMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  group.add(torso);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), skinMat);
  head.position.y = 1.32;
  head.castShadow = true;
  group.add(head);

  // Arms pivoted at shoulder (y = 1.06)
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.32, 4, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(0, 1.06, -0.22);
  const leftArmMesh = new THREE.Mesh(armGeo, torsoMat);
  leftArmMesh.position.y = -0.18;
  leftArm.add(leftArmMesh);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0, 1.06, 0.22);
  const rightArmMesh = new THREE.Mesh(armGeo, torsoMat);
  rightArmMesh.position.y = -0.18;
  rightArm.add(rightArmMesh);

  // Carried prop: Employee carries executive briefcase, Customer carries retail shopping bag
  const prop = isEmployee
    ? new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.08), bagMat)
    : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.14), bagMat);
  prop.position.set(0, -0.42, 0.02);
  prop.castShadow = true;
  rightArm.add(prop);

  group.add(rightArm);

  return { group, leftLeg, rightLeg, leftArm, rightArm };
}

/**
 * 7-part Campus Data Center & Network Operations (NOC) Annex, pivoted at y = 0.
 */
export function createCampusDataCenterAnnex(primaryHex: string, accentHex: string): THREE.Group {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.12 });
  const aluminumMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.88,
    anisotropy: 0.6,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.3,
    transparent: true,
    opacity: 0.55,
    clearcoat: 1.0,
  });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.5, metalness: 0.65 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(primaryHex),
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  // 1. Concrete foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.45, 5.8), concreteMat);
  plinth.position.y = 0.225;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  // 2. Brushed aluminum structural frame & roof slab
  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.35, 5.6), aluminumMat);
  roof.position.y = 3.65;
  roof.castShadow = true;
  group.add(roof);

  // Corner structural columns
  const colGeo = new THREE.BoxGeometry(0.28, 3.2, 0.28);
  for (const [cx, cz] of [
    [-3.55, -2.55],
    [3.55, -2.55],
    [-3.55, 2.55],
    [3.55, 2.55],
  ]) {
    const col = new THREE.Mesh(colGeo, aluminumMat);
    col.position.set(cx, 2.05, cz);
    col.castShadow = true;
    group.add(col);
  }

  // 3. Glass server hall enclosure
  const hall = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.0, 5.0), glassMat);
  hall.position.y = 1.95;
  group.add(hall);

  // 4. Interior server rack aisles with glowing telemetry strips
  for (let i = -2; i <= 2; i++) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.4, 3.4), rackMat);
    rack.position.set(i * 1.25, 1.65, 0);
    group.add(rack);

    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 3.44), ledMat);
    ledStrip.position.set(i * 1.25, 1.65, 0);
    group.add(ledStrip);
  }

  // 5. Rooftop precision CRAC cooling units
  for (const cx of [-2.0, 0.2]) {
    const crac = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 1.8), aluminumMat);
    crac.position.set(cx, 4.2, 0.4);
    crac.castShadow = true;
    group.add(crac);
  }

  // 6. Satellite & microwave uplink dish (LatheGeometry)
  const dishPoints = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.45, 0.08),
    new THREE.Vector2(0.8, 0.28),
    new THREE.Vector2(0.85, 0.34),
  ];
  const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPoints, 18), aluminumMat);
  dish.position.set(2.3, 4.5, -1.0);
  dish.rotation.x = Math.PI / 4;
  group.add(dish);

  const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 10), concreteMat);
  dishMast.position.set(2.3, 4.15, -1.0);
  group.add(dishMast);

  return group;
}

/**
 * 4-part Campus Employee Network Workstation Pod, pivoted at y = 0.
 */
export function createCampusNetworkPod(primaryHex: string, accentHex: string): THREE.Group {
  const group = new THREE.Group();

  const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.2 });
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(primaryHex),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // 1. Raised composite deck
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.25, 0.22, 16), deckMat);
  deck.position.y = 0.11;
  deck.receiveShadow = true;
  group.add(deck);

  // 2. Central network fiber hub column
  const hubCol = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.4, 12), metalMat);
  hubCol.position.y = 1.3;
  hubCol.castShadow = true;
  group.add(hubCol);

  // 3. Three radial dual-screen workstations
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.6), metalMat);
    desk.position.set(Math.cos(ang) * 1.1, 0.92, Math.sin(ang) * 1.1);
    desk.rotation.y = -ang + Math.PI / 2;
    group.add(desk);

    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.06), screenMat);
    monitor.position.set(Math.cos(ang) * 0.95, 1.22, Math.sin(ang) * 0.95);
    monitor.rotation.y = -ang + Math.PI / 2;
    group.add(monitor);
  }

  // 4. Overhead canopy ring
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.1, 16), metalMat);
  canopy.position.y = 2.55;
  canopy.castShadow = true;
  group.add(canopy);

  return group;
}

