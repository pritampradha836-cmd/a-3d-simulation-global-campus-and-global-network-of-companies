import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MNC_CATALOG } from '../data/mncCatalog.ts';
import type {
  LiveAircraft,
  LiveStockQuote,
  LogisticsHub,
  MncCatalogEntry,
  RouteMode,
  SupplyChainRoute,
  WeatherTelemetry,
} from '../types/global.ts';
import {
  createCampusDataCenterAnnex,
  createCampusNetworkPod,
  createCommuterFigure,
  createCorporateCampusBuilding,
  createDeliveryTruck,
  createGlobeHubBeacon,
  createRetailStorefront,
  type ArticulatedCommuter,
} from './proceduralModels.ts';
import {
  createEarthTextures,
  createPlazaTextures,
  createRadialContactShadowTexture,
} from './proceduralTextures.ts';

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const GLOBE_RADIUS = 3.2;

function latLonToVec3(lat: number, lon: number, radius: number, target = new THREE.Vector3()): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  target.x = -radius * Math.sin(phi) * Math.cos(theta);
  target.z = radius * Math.sin(phi) * Math.sin(theta);
  target.y = radius * Math.cos(phi);
  return target;
}

export interface SceneCallbacks {
  onSelectCompany: (symbol: string) => void;
  onSelectHub: (hubId: string) => void;
  onContextLostChange: (lost: boolean) => void;
}

interface RouteVisual {
  route: SupplyChainRoute;
  curve: THREE.CatmullRomCurve3;
  tube: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

interface CommuterAgent {
  rig: ArticulatedCommuter;
  isEmployee: boolean;
  startX: number;
  endX: number;
  laneZ: number;
  phase: number;
  speed: number;
  stationary?: boolean;
}

interface TruckAgent {
  group: THREE.Group;
  laneZ: number;
  dir: number;
  offset: number;
  speed: number;
}

export class GlobalSceneEngine {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private frameId = 0;
  private disposed = false;

  // Groups
  private globeRoot = new THREE.Group();
  private campusRoot = new THREE.Group();
  private routesGroup = new THREE.Group();
  private beaconsGroup = new THREE.Group();

  // Textures & disposables
  private earthTextures: ReturnType<typeof createEarthTextures>;
  private plazaTextures: ReturnType<typeof createPlazaTextures>;
  private contactShadowTex: THREE.CanvasTexture;
  private campusDisposeFn: (() => void) | null = null;
  private pmremTexture: THREE.Texture;

  // Dynamic Scene State
  private companies: MncCatalogEntry[] = [...MNC_CATALOG];
  private sceneMode: 'globe' | 'campus' = 'globe';
  private selectedSymbol = 'GOOGL';
  private routeFilter: RouteMode = 'all';
  private routeVisuals: RouteVisual[] = [];
  private beaconRefs = new Map<
    string,
    {
      group: THREE.Group;
      ring: THREE.Mesh;
      core: THREE.Mesh;
      kind: 'company' | 'hub';
      id: string;
      surfacePos: THREE.Vector3;
    }
  >();
  private clickableMeshes: THREE.Object3D[] = [];

  // Instanced meshes
  private routePulseMesh: THREE.InstancedMesh;
  private flightInstanceMesh: THREE.InstancedMesh;
  private liveFlights: LiveAircraft[] = [];
  private rainMesh: THREE.InstancedMesh | null = null;

  // Campus dynamic actors & campus data network curves
  private campusBeacon: THREE.Mesh | null = null;
  private campusFiberCurves: THREE.CatmullRomCurve3[] = [];
  private campusPacketMesh: THREE.InstancedMesh | null = null;
  private commuters: CommuterAgent[] = [];
  private trucks: TruckAgent[] = [];
  private campusIntensity = 1.0;
  private campusRainIntensity = 0;

  // Smooth camera transition targets
  private camTransitionActive = false;
  private camTargetPos = new THREE.Vector3(0, 2.2, 8.6);
  private camTargetLook = new THREE.Vector3(0, 0, 0);

  // Lighting
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private lastHoverCheck = 0;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.FogExp2(0x070b14, 0.014);

    // Mandatory studio environment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremTexture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 220);
    this.camera.position.copy(this.camTargetPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = 26;
    this.controls.enablePan = false;
    this.controls.autoRotate = !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.35;

    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
      this.controls.autoRotate = false;
    });

    // 3-point warm/cool studio lighting rig
    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 2.1);
    this.keyLight.position.set(14, 18, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    const d = 26;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    this.scene.add(this.hemiLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-14, 8, -14);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.earthTextures = createEarthTextures(maxAniso);
    this.plazaTextures = createPlazaTextures(maxAniso);
    this.contactShadowTex = createRadialContactShadowTexture();

    this.buildGlobeScene();

    // Instanced route pulses (up to 64)
    this.routePulseMesh = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.032, 0.09, 4, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      }),
      64,
    );
    this.routePulseMesh.frustumCulled = false;
    this.globeRoot.add(this.routePulseMesh);

    // Instanced live ADS-B aircraft markers
    const planeGeo = new THREE.ConeGeometry(0.042, 0.13, 4);
    planeGeo.rotateX(Math.PI / 2);
    this.flightInstanceMesh = new THREE.InstancedMesh(
      planeGeo,
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
      64,
    );
    this.flightInstanceMesh.count = 0;
    this.flightInstanceMesh.frustumCulled = false;
    this.globeRoot.add(this.flightInstanceMesh);

    this.scene.add(this.globeRoot);
    this.campusRoot.visible = false;
    this.scene.add(this.campusRoot);

    this.buildCampusScene(this.companies[0]);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.raycaster.layers.set(1);
    this.bindEvents();
    this.tick();
  }

  private buildGlobeScene() {
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: this.earthTextures.map,
      roughnessMap: this.earthTextures.roughnessMap,
      roughness: 0.88,
      metalness: 0.12,
      bumpMap: this.earthTextures.bumpMap,
      bumpScale: 0.035,
    });
    const earth = new THREE.Mesh(earthGeo, earthMat);
    earth.receiveShadow = true;
    this.globeRoot.add(earth);

    const atmosGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.045, 48, 36);
    const atmosMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        glowColor: { value: new THREE.Color(0x38bdf8) },
      },
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        uniform vec3 glowColor;
        void main() {
          float intensity = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
          gl_FragColor = vec4(glowColor, clamp(intensity * 0.75, 0.0, 0.65));
        }
      `,
    });
    const atmos = new THREE.Mesh(atmosGeo, atmosMat);
    this.globeRoot.add(atmos);

    const gimbalMat = new THREE.MeshPhysicalMaterial({
      color: 0x334155,
      roughness: 0.3,
      metalness: 0.85,
      clearcoat: 0.4,
    });
    const eqRing = new THREE.Mesh(new THREE.TorusGeometry(GLOBE_RADIUS * 1.24, 0.015, 8, 96), gimbalMat);
    eqRing.rotation.x = Math.PI / 2;
    this.globeRoot.add(eqRing);

    const tiltedRing = new THREE.Mesh(new THREE.TorusGeometry(GLOBE_RADIUS * 1.32, 0.01, 8, 96), gimbalMat);
    tiltedRing.rotation.set(Math.PI / 3, Math.PI / 6, 0);
    this.globeRoot.add(tiltedRing);

    const starCount = 280;
    const starMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.035, 0),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8 }),
      starCount,
    );
    for (let i = 0; i < starCount; i++) {
      const r = 18 + ((i * 73) % 16);
      const theta = i * 2.39996;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / starCount);
      _dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta),
      );
      _dummy.scale.setScalar(0.5 + (i % 5) * 0.25);
      _dummy.updateMatrix();
      starMesh.setMatrixAt(i, _dummy.matrix);
    }
    starMesh.instanceMatrix.needsUpdate = true;
    starMesh.computeBoundingSphere();
    this.globeRoot.add(starMesh);

    this.syncCompanyBeacons(this.companies);

    this.globeRoot.add(this.beaconsGroup);
    this.globeRoot.add(this.routesGroup);
  }

  public syncCompanyBeacons(companies: MncCatalogEntry[]) {
    this.companies = companies;
    for (const company of companies) {
      const key = `company:${company.symbol}`;
      if (this.beaconRefs.has(key)) continue;
      const pos = latLonToVec3(company.lat, company.lon, GLOBE_RADIUS);
      const beacon = createGlobeHubBeacon(company.primaryColor, company.accentColor, false);
      beacon.group.position.copy(pos);
      beacon.group.quaternion.setFromUnitVectors(_up, pos.clone().normalize());
      beacon.hitProxy.userData = { kind: 'company', id: company.symbol };
      this.clickableMeshes.push(beacon.hitProxy);
      this.beaconsGroup.add(beacon.group);
      this.beaconRefs.set(key, {
        group: beacon.group,
        ring: beacon.ring,
        core: beacon.core,
        kind: 'company',
        id: company.symbol,
        surfacePos: pos.clone(),
      });
    }
  }

  private buildCampusScene(company: MncCatalogEntry) {
    if (this.campusDisposeFn) {
      this.campusDisposeFn();
      this.campusDisposeFn = null;
    }
    while (this.campusRoot.children.length > 0) {
      this.campusRoot.remove(this.campusRoot.children[0]);
    }
    this.commuters = [];
    this.trucks = [];
    this.campusFiberCurves = [];
    this.campusPacketMesh = null;
    this.rainMesh = null;

    // 1. Ground Plaza & Logistics Avenue
    const groundGeo = new THREE.PlaneGeometry(54, 54);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.plazaTextures.map,
      roughnessMap: this.plazaTextures.roughnessMap,
      roughness: 0.85,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.campusRoot.add(ground);

    const skirtGeo = new THREE.RingGeometry(27, 90, 48);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.95,
      metalness: 0.05,
    });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.y = -0.02;
    this.campusRoot.add(skirt);

    // 2. Corporate HQ Tower (North-West quadrant)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const hq = createCorporateCampusBuilding(company.primaryColor, company.accentColor, maxAniso);
    hq.group.position.set(-6.0, 0, -10.5);
    this.campusRoot.add(hq.group);
    this.campusBeacon = hq.beacon;
    this.campusDisposeFn = hq.dispose;

    const hqShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 11),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    hqShadow.rotation.x = -Math.PI / 2;
    hqShadow.position.set(-6.0, 0.02, -10.5);
    this.campusRoot.add(hqShadow);

    // 3. Campus Data Center & NOC Annex (North-East quadrant)
    const dcAnnex = createCampusDataCenterAnnex(company.primaryColor, company.accentColor);
    dcAnnex.position.set(8.5, 0, -10.5);
    this.campusRoot.add(dcAnnex);

    const dcShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 9),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      }),
    );
    dcShadow.rotation.x = -Math.PI / 2;
    dcShadow.position.set(8.5, 0.02, -10.5);
    this.campusRoot.add(dcShadow);

    // 4. Retail Storefront & Fulfillment Plaza (South-East quadrant)
    const retail = createRetailStorefront(company.primaryColor, company.accentColor);
    retail.position.set(4.0, 0, 10.5);
    this.campusRoot.add(retail);

    const retailShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 10),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      }),
    );
    retailShadow.rotation.x = -Math.PI / 2;
    retailShadow.position.set(4.0, 0.02, 10.5);
    this.campusRoot.add(retailShadow);

    // 5. Two Campus Employee Network Pods (collaborative terminals connected to fiber ring)
    const podLocations: Array<[number, number]> = [
      [-9.5, 9.5],
      [15.0, -5.8],
    ];
    for (const [px, pz] of podLocations) {
      const pod = createCampusNetworkPod(company.primaryColor, company.accentColor);
      pod.position.set(px, 0, pz);
      this.campusRoot.add(pod);
    }

    // 6. Elevated Campus Fiber-Optic Network Conduits linking HQ <-> Data Center <-> Pods <-> Retail
    const conduitPoints: Array<[THREE.Vector3, THREE.Vector3]> = [
      [new THREE.Vector3(-2.6, 2.2, -10.5), new THREE.Vector3(4.8, 2.2, -10.5)], // HQ -> Data Center
      [new THREE.Vector3(8.5, 1.5, -7.8), new THREE.Vector3(15.0, 1.5, -5.8)], // Data Center -> East Pod
      [new THREE.Vector3(-6.0, 0.35, -7.0), new THREE.Vector3(-9.5, 0.35, 7.8)], // HQ -> West Pod
      [new THREE.Vector3(8.5, 0.35, -7.6), new THREE.Vector3(4.0, 0.35, 7.6)], // Data Center -> Retail POS
    ];
    const fiberMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.72,
    });
    for (const [a, b] of conduitPoints) {
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y += a.y > 1 ? 0.9 : 0.35;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      this.campusFiberCurves.push(curve);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.08, 8, false), fiberMat);
      this.campusRoot.add(tube);
    }

    // Instanced campus optical data packets flowing along fiber conduits
    this.campusPacketMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
      16,
    );
    this.campusPacketMesh.frustumCulled = false;
    this.campusRoot.add(this.campusPacketMesh);

    // 7. Instanced Architectural Plaza Trees
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.4, 8);
    const canopyGeo = new THREE.DodecahedronGeometry(0.95, 1);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.82 });
    const treePositions: Array<[number, number]> = [
      [-17, -6], [-13, -6], [2, -6], [12, -6], [19, -6],
      [-17, 6], [-13, 6], [-4, 6], [14, 6], [19, 6],
      [-18, -14], [16, -14], [-16, 15], [16, 15],
      [-21, 0], [21, 0], [-21, -10], [21, -10],
      [-21, 10], [21, 10], [-1, -18], [8, -18], [-8, 18], [8, 18],
    ];
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
    trunks.castShadow = true;
    canopies.castShadow = true;

    treePositions.forEach(([tx, tz], idx) => {
      const scale = 0.85 + (idx % 4) * 0.12;
      _dummy.position.set(tx, 0.7 * scale, tz);
      _dummy.scale.set(scale, scale, scale);
      _dummy.rotation.set(0, idx * 0.7, 0);
      _dummy.updateMatrix();
      trunks.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(tx, 1.9 * scale, tz);
      _dummy.scale.set(scale, scale * 1.15, scale);
      _dummy.updateMatrix();
      canopies.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.36 + (idx % 3) * 0.02, 0.55, 0.24 + (idx % 3) * 0.04);
      canopies.setColorAt(idx, _color);
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.campusRoot.add(trunks);
    this.campusRoot.add(canopies);

    // 8. Delivery Fleet Trucks along Logistics Avenue
    const truckSpecs = [
      { laneZ: -1.8, dir: 1, offset: -18, speed: 4.8 },
      { laneZ: 1.8, dir: -1, offset: 14, speed: 4.1 },
      { laneZ: -1.8, dir: 1, offset: 4, speed: 5.2 },
    ];
    for (const spec of truckSpecs) {
      const truck = createDeliveryTruck(company.primaryColor, company.accentColor);
      truck.position.set(spec.offset, 0, spec.laneZ);
      if (spec.dir < 0) truck.rotation.y = Math.PI;
      this.campusRoot.add(truck);
      this.trucks.push({ group: truck, ...spec });
    }

    // 9. Employees (walking between HQ, Data Center & Network Pods + stationed at Network Pods) & Customers
    for (let i = 0; i < 18; i++) {
      const isEmployee = i < 11;
      const rig = createCommuterFigure(isEmployee, company.primaryColor, company.accentColor);
      if (i >= 8 && i < 11) {
        // Employees stationed at the Campus Network Pods working on terminals
        const podIdx = i === 8 ? 0 : 1;
        const [px, pz] = podLocations[podIdx];
        const angle = (i - 8) * 1.8;
        rig.group.position.set(px + Math.cos(angle) * 1.65, 0.2, pz + Math.sin(angle) * 1.65);
        rig.group.rotation.y = -angle - Math.PI / 2;
        this.campusRoot.add(rig.group);
        this.commuters.push({
          rig,
          isEmployee: true,
          startX: rig.group.position.x,
          endX: rig.group.position.x,
          laneZ: rig.group.position.z,
          phase: i * 0.9,
          speed: 0,
          stationary: true,
        });
      } else {
        const laneZ = isEmployee ? -5.2 - (i % 4) * 0.85 : 5.4 + (i % 3) * 0.9;
        const startX = -16 + (i % 5) * 2;
        const endX = 16 - (i % 4) * 2;
        rig.group.position.set(startX, 0, laneZ);
        this.campusRoot.add(rig.group);
        this.commuters.push({
          rig,
          isEmployee,
          startX,
          endX,
          laneZ,
          phase: i * 0.85,
          speed: 1.45 + (i % 4) * 0.22,
        });
      }
    }

    // 10. Precipitation InstancedMesh (shown only when real Open-Meteo precipitation > 0)
    const rainGeo = new THREE.BoxGeometry(0.03, 0.55, 0.03);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.45,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, 140);
    this.rainMesh.visible = this.campusRainIntensity > 0;
    this.rainMesh.frustumCulled = false;
    this.campusRoot.add(this.rainMesh);
  }

  public updateData(params: {
    companies: MncCatalogEntry[];
    quotes: Record<string, LiveStockQuote>;
    hubs: LogisticsHub[];
    routes: SupplyChainRoute[];
    flights: LiveAircraft[];
    hqWeather: Record<string, WeatherTelemetry>;
  }) {
    const { companies, quotes, hubs, routes, flights, hqWeather } = params;
    this.syncCompanyBeacons(companies);
    this.liveFlights = flights.slice(0, 64);

    for (const company of companies) {
      const ref = this.beaconRefs.get(`company:${company.symbol}`);
      const quote = quotes[company.symbol];
      if (ref && quote) {
        const mat = ref.core.material as THREE.MeshStandardMaterial;
        if (quote.changePercent >= 0.4) {
          mat.emissive.setHex(0x10b981);
        } else if (quote.changePercent <= -0.4) {
          mat.emissive.setHex(0xef4444);
        } else {
          mat.emissive.set(company.accentColor);
        }
      }
    }

    for (const hub of hubs) {
      const key = `hub:${hub.id}`;
      let ref = this.beaconRefs.get(key);
      if (!ref) {
        const color = hub.kind === 'ixp' ? '#22d3ee' : hub.kind === 'air' ? '#38bdf8' : '#f59e0b';
        const beacon = createGlobeHubBeacon(color, color, true);
        const pos = latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS);
        beacon.group.position.copy(pos);
        beacon.group.quaternion.setFromUnitVectors(_up, pos.clone().normalize());
        beacon.hitProxy.userData = { kind: 'hub', id: hub.id };
        this.clickableMeshes.push(beacon.hitProxy);
        this.beaconsGroup.add(beacon.group);
        ref = {
          group: beacon.group,
          ring: beacon.ring,
          core: beacon.core,
          kind: 'hub',
          id: hub.id,
          surfacePos: pos.clone(),
        };
        this.beaconRefs.set(key, ref);
      }
      const mat = ref.core.material as THREE.MeshStandardMaterial;
      if (hub.kind === 'ixp') mat.emissive.setHex(0x22d3ee);
      else if (hub.status === 'delayed') mat.emissive.setHex(0xef4444);
      else if (hub.status === 'caution') mat.emissive.setHex(0xf59e0b);
      else mat.emissive.setHex(0x10b981);
    }

    while (this.routesGroup.children.length > 0) {
      const child = this.routesGroup.children[0] as THREE.Mesh;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
      this.routesGroup.remove(child);
    }
    this.routeVisuals = [];

    for (const route of routes) {
      const start = latLonToVec3(route.originLat, route.originLon, GLOBE_RADIUS + 0.02);
      const end = latLonToVec3(route.destinationLat, route.destinationLon, GLOBE_RADIUS + 0.02);
      const dist = start.distanceTo(end);
      const arcHeight = GLOBE_RADIUS + (route.mode === 'data' ? 0.1 : 0.18) + dist * (route.mode === 'data' ? 0.09 : 0.14);

      const pts: THREE.Vector3[] = [];
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const p = new THREE.Vector3().lerpVectors(start, end, t);
        const bulge = Math.sin(t * Math.PI) * (arcHeight - GLOBE_RADIUS);
        p.normalize().multiplyScalar(GLOBE_RADIUS + 0.02 + bulge);
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const radius = route.mode === 'data' ? 0.011 : route.mode === 'air' ? 0.012 : 0.017;
      const tubeGeo = new THREE.TubeGeometry(curve, 36, radius, 6, false);
      const colorHex =
        route.mode === 'data'
          ? 0x22d3ee
          : route.status === 'delayed'
            ? 0xef4444
            : route.status === 'caution'
              ? 0xf59e0b
              : route.mode === 'air'
                ? 0x38bdf8
                : 0x10b981;
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: route.mode === 'data' ? 0.65 : route.status === 'delayed' ? 0.75 : 0.42,
        roughness: 0.35,
        transparent: true,
        opacity: 0.88,
      });
      const tube = new THREE.Mesh(tubeGeo, mat);
      this.routesGroup.add(tube);
      this.routeVisuals.push({ route, curve, tube, material: mat });
    }

    this.applyRouteFilterVisibility();

    this.flightInstanceMesh.count = this.liveFlights.length;
    this.liveFlights.forEach((f, idx) => {
      const altScale = GLOBE_RADIUS + 0.08 + Math.min(f.altitudeFt / 45000, 1) * 0.12;
      latLonToVec3(f.lat, f.lon, altScale, _vec3);
      _dummy.position.copy(_vec3);
      _vec3b.copy(_vec3).normalize();
      _dummy.quaternion.setFromUnitVectors(_up, _vec3b);
      _dummy.rotateY((f.trackDeg * Math.PI) / 180);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.flightInstanceMesh.setMatrixAt(idx, _dummy.matrix);
    });
    this.flightInstanceMesh.instanceMatrix.needsUpdate = true;
    this.flightInstanceMesh.computeBoundingSphere();

    const curWeather = hqWeather[this.selectedSymbol];
    const curQuote = quotes[this.selectedSymbol];
    this.campusIntensity = curQuote ? THREE.MathUtils.clamp(1 + Math.abs(curQuote.changePercent) * 0.18, 0.85, 1.8) : 1;
    this.campusRainIntensity = curWeather && (curWeather.precipitationMm > 0 || curWeather.weatherCode >= 51) ? 1 : 0;
    if (this.rainMesh) {
      this.rainMesh.visible = this.sceneMode === 'campus' && this.campusRainIntensity > 0;
    }
  }

  public setRouteFilter(mode: RouteMode) {
    this.routeFilter = mode;
    this.applyRouteFilterVisibility();
  }

  private applyRouteFilterVisibility() {
    for (const rv of this.routeVisuals) {
      let show = true;
      if (this.routeFilter === 'maritime') show = rv.route.mode === 'maritime';
      else if (this.routeFilter === 'air') show = rv.route.mode === 'air';
      else if (this.routeFilter === 'data') show = rv.route.mode === 'data';
      else if (this.routeFilter === 'delayed') show = rv.route.status !== 'nominal';
      rv.tube.visible = show;
    }
  }

  public setViewMode(mode: 'globe' | 'campus', symbol?: string) {
    const prevSymbol = this.selectedSymbol;
    if (symbol) this.selectedSymbol = symbol;
    this.sceneMode = mode;

    if (mode === 'globe') {
      this.globeRoot.visible = true;
      this.campusRoot.visible = false;
      this.controls.minDistance = 4.6;
      this.controls.maxDistance = 26;
      this.controls.maxPolarAngle = Math.PI;
      if (symbol) {
        this.focusCompanyOnGlobe(symbol);
      } else {
        this.camTargetPos.set(0, 2.2, 8.6);
        this.camTargetLook.set(0, 0, 0);
        this.camTransitionActive = true;
      }
    } else {
      const company = this.companies.find((c) => c.symbol === this.selectedSymbol) ?? this.companies[0];
      if (prevSymbol !== company.symbol || this.campusRoot.children.length === 0) {
        this.buildCampusScene(company);
      }
      this.globeRoot.visible = false;
      this.campusRoot.visible = true;
      this.controls.autoRotate = false;
      this.controls.minDistance = 10;
      this.controls.maxDistance = 44;
      this.controls.maxPolarAngle = Math.PI / 2.15;
      this.camTargetPos.set(17, 13.5, 22);
      this.camTargetLook.set(0, 3.2, 0);
      this.camTransitionActive = true;
    }
  }

  public focusCompanyOnGlobe(symbol: string) {
    this.selectedSymbol = symbol;
    const ref = this.beaconRefs.get(`company:${symbol}`);
    if (ref && this.sceneMode === 'globe') {
      const dir = ref.surfacePos.clone().normalize();
      this.camTargetPos.copy(dir.multiplyScalar(7.6));
      this.camTargetPos.y += 1.0;
      this.camTargetLook.set(0, 0, 0);
      this.camTransitionActive = true;
    }
  }

  public focusHubOnGlobe(hubId: string) {
    const ref = this.beaconRefs.get(`hub:${hubId}`);
    if (ref && this.sceneMode === 'globe') {
      const dir = ref.surfacePos.clone().normalize();
      this.camTargetPos.copy(dir.multiplyScalar(7.4));
      this.camTargetPos.y += 0.9;
      this.camTargetLook.set(0, 0, 0);
      this.camTransitionActive = true;
    }
  }

  public setCampusPreset(preset: 'overview' | 'hq' | 'network' | 'retail') {
    if (this.sceneMode !== 'campus') return;
    if (preset === 'hq') {
      this.camTargetPos.set(-14, 9.5, 6);
      this.camTargetLook.set(-6.0, 5.5, -10.5);
    } else if (preset === 'network') {
      this.camTargetPos.set(17, 8.5, 3);
      this.camTargetLook.set(8.5, 2.2, -9.5);
    } else if (preset === 'retail') {
      this.camTargetPos.set(14, 7.5, -3);
      this.camTargetLook.set(4.0, 2.2, 10.5);
    } else {
      this.camTargetPos.set(17, 13.5, 22);
      this.camTargetLook.set(0, 3.2, 0);
    }
    this.camTransitionActive = true;
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('click', this.handleClick);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private updatePointer(event: MouseEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove = (event: MouseEvent) => {
    if (this.sceneMode !== 'globe') {
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverCheck < 55) return;
    this.lastHoverCheck = now;

    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handleClick = (event: MouseEvent) => {
    if (this.sceneMode !== 'globe') return;
    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
    if (hits.length > 0) {
      const meta = hits[0].object.userData as { kind?: string; id?: string };
      if (meta.kind === 'company' && meta.id) {
        this.callbacks.onSelectCompany(meta.id);
      } else if (meta.kind === 'hub' && meta.id) {
        this.callbacks.onSelectHub(meta.id);
      }
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLostChange(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLostChange(false);
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();

    if (this.camTransitionActive) {
      const alpha = 1 - Math.exp(-4.5 * dt);
      this.camera.position.lerp(this.camTargetPos, alpha);
      this.controls.target.lerp(this.camTargetLook, alpha);
      if (
        this.camera.position.distanceTo(this.camTargetPos) < 0.04 &&
        this.controls.target.distanceTo(this.camTargetLook) < 0.04
      ) {
        this.camTransitionActive = false;
      }
    }

    this.controls.update();

    if (this.sceneMode === 'globe') {
      this.beaconRefs.forEach((b, key) => {
        const isSelected = key === `company:${this.selectedSymbol}`;
        b.core.rotation.y = elapsed * (isSelected ? 2.4 : 1.1);
        const s = isSelected ? 1.45 + Math.sin(elapsed * 3) * 0.15 : 1.0;
        b.ring.scale.setScalar(s);
      });

      let pulseIdx = 0;
      const visibleRoutes = this.routeVisuals.filter((rv) => rv.tube.visible);
      for (let i = 0; i < visibleRoutes.length; i++) {
        const rv = visibleRoutes[i];
        const speed = rv.route.mode === 'data' ? 0.34 : rv.route.mode === 'air' ? 0.18 : 0.075;
        const speedMult = rv.route.status === 'delayed' ? 0.45 : 1.0;
        const countPerRoute = 3;
        for (let k = 0; k < countPerRoute && pulseIdx < 64; k++) {
          const t = (elapsed * speed * speedMult + k / countPerRoute + i * 0.17) % 1;
          rv.curve.getPointAt(t, _vec3);
          rv.curve.getTangentAt(t, _vec3b);
          _dummy.position.copy(_vec3);
          _dummy.quaternion.setFromUnitVectors(_up, _vec3b);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          this.routePulseMesh.setMatrixAt(pulseIdx, _dummy.matrix);
          pulseIdx++;
        }
      }
      this.routePulseMesh.count = pulseIdx;
      this.routePulseMesh.instanceMatrix.needsUpdate = true;
      this.routePulseMesh.computeBoundingSphere();
    } else {
      if (this.campusBeacon) {
        this.campusBeacon.rotation.y = elapsed * 1.4;
      }

      // Animate campus fiber data packets
      if (this.campusPacketMesh && this.campusFiberCurves.length > 0) {
        let pIdx = 0;
        for (let c = 0; c < this.campusFiberCurves.length; c++) {
          const curve = this.campusFiberCurves[c];
          for (let k = 0; k < 4 && pIdx < 16; k++) {
            const t = (elapsed * 0.42 + k * 0.25 + c * 0.13) % 1;
            curve.getPointAt(t, _vec3);
            _dummy.position.copy(_vec3);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.setScalar(1);
            _dummy.updateMatrix();
            this.campusPacketMesh.setMatrixAt(pIdx, _dummy.matrix);
            pIdx++;
          }
        }
        this.campusPacketMesh.count = pIdx;
        this.campusPacketMesh.instanceMatrix.needsUpdate = true;
        this.campusPacketMesh.computeBoundingSphere();
      }

      for (const agent of this.commuters) {
        if (agent.stationary) {
          // Slight natural keyboard/terminal movement for employees at Campus Network Pods
          const bob = Math.sin(elapsed * 3.5 + agent.phase) * 0.08;
          agent.rig.leftArm.rotation.z = -0.35 + bob;
          agent.rig.rightArm.rotation.z = -0.35 - bob;
          continue;
        }
        const span = agent.endX - agent.startX;
        const progress = ((elapsed * agent.speed * this.campusIntensity + agent.phase * 3) % (span * 2));
        const forward = progress <= span;
        const x = forward ? agent.startX + progress : agent.endX - (progress - span);
        agent.rig.group.position.set(x, 0, agent.laneZ);
        agent.rig.group.rotation.y = forward ? Math.PI / 2 : -Math.PI / 2;

        const stride = Math.sin(elapsed * 6.5 * this.campusIntensity + agent.phase) * 0.55;
        agent.rig.leftLeg.rotation.z = stride;
        agent.rig.rightLeg.rotation.z = -stride;
        agent.rig.leftArm.rotation.z = -stride * 0.7;
        agent.rig.rightArm.rotation.z = stride * 0.7;
      }

      for (const truck of this.trucks) {
        const loop = 48;
        const x =
          truck.dir > 0
            ? ((elapsed * truck.speed + truck.offset + 24) % loop) - 24
            : 24 - ((elapsed * truck.speed + truck.offset + 24) % loop);
        truck.group.position.x = x;
      }

      if (this.rainMesh && this.rainMesh.visible) {
        for (let i = 0; i < 140; i++) {
          const rx = ((i * 7.31) % 44) - 22;
          const rz = ((i * 13.17) % 44) - 22;
          const ry = 18 - ((elapsed * 16 + i * 1.9) % 18);
          _dummy.position.set(rx, ry, rz);
          _dummy.rotation.set(0, 0, 0.12);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          this.rainMesh.setMatrixAt(i, _dummy.matrix);
        }
        this.rainMesh.instanceMatrix.needsUpdate = true;
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('click', this.handleClick);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.earthTextures.dispose();
    this.plazaTextures.dispose();
    this.contactShadowTex.dispose();
    this.pmremTexture.dispose();
    if (this.campusDisposeFn) this.campusDisposeFn();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
