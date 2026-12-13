import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArrowLeft, ChevronDown, ChevronUp, Layers, RotateCcw, Eye } from 'lucide-react';

type ModelId = 'calculator' | 'arduino' | 'caliper';
type CameraPreset = 'hero' | 'top' | 'side';
type ConditionMode = 'original' | 'inspect';

interface PartEntry {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  inspectable?: boolean;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { pos: [3.2, 2.3, 3.6], target: [0, 0.45, 0] },
  top: { pos: [0.05, 4.4, 0.7], target: [0, 0.25, 0] },
  side: { pos: [4.2, 1.0, 0.2], target: [0, 0.4, 0] },
};

const _dampTarget = new THREE.Vector3();

function createLcdTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9bb8a0';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#6f8f76';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#192a1e';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('DEG   MATH   D/dx', 24, 38);
  ctx.font = 'bold 34px monospace';
  ctx.fillText('∫₀¹ (x² + 2x) dx', 24, 108);
  ctx.font = 'bold 46px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('1.333333', 484, 212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPcbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 512, 384);

  // Subtle copper traces
  ctx.strokeStyle = '#146b99';
  ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.moveTo(70 + i * 26, 40);
    ctx.lineTo(95 + i * 24, 175);
    ctx.lineTo(130 + i * 20, 320);
    ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('PSG iTECH LAB · UNO R3', 100, 128);
  ctx.font = 'bold 16px monospace';
  ctx.fillText('DIGITAL PWM ~  13 12 11 10 9 8', 110, 44);
  ctx.fillText('POWER   A0 A1 A2 A3 A4 A5', 140, 356);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCaliperScaleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#1e293b';
  for (let i = 0; i <= 100; i++) {
    const x = 30 + i * 9.5;
    const isMajor = i % 10 === 0;
    const isMid = i % 5 === 0;
    const len = isMajor ? 46 : isMid ? 32 : 20;
    ctx.fillRect(x, 0, isMajor ? 3 : 1.5, len);
    if (isMajor) {
      ctx.font = 'bold 20px monospace';
      ctx.fillText(String(i), x - 6, 72);
    }
  }
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('STAINLESS HARDENED 0.02mm', 520, 106);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoundedPlateShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function buildCalculatorGroup(maxAniso: number): { group: THREE.Group; parts: PartEntry[] } {
  const group = new THREE.Group();
  const parts: PartEntry[] = [];

  // 1. Primary silhouette: beveled slate polymer body
  const bodyShape = createRoundedPlateShape(1.5, 2.6, 0.14);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  bodyGeo.rotateX(-Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e2235, roughness: 0.72, metalness: 0.08 });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.set(0, 0.06, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  parts.push({ object: body, basePos: body.position.clone(), explodeOffset: new THREE.Vector3(0, 0, 0) });

  // 2. Brushed aluminum top face bezel
  const bezelShape = createRoundedPlateShape(1.36, 2.42, 0.1);
  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  bezelGeo.rotateX(-Math.PI / 2);
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.82 });
  const bezel = new THREE.Mesh(bezelGeo, bezelMat);
  bezel.position.set(0, 0.29, 0);
  bezel.castShadow = true;
  group.add(bezel);
  parts.push({
    object: bezel,
    basePos: bezel.position.clone(),
    explodeOffset: new THREE.Vector3(0, 0.35, 0),
    inspectable: true,
  });

  // 3. LCD Display glass + CanvasTexture
  const lcdTex = createLcdTexture();
  lcdTex.anisotropy = maxAniso;
  const lcdMat = new THREE.MeshPhysicalMaterial({
    map: lcdTex,
    roughness: 0.15,
    metalness: 0.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const lcd = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.03, 0.54), lcdMat);
  lcd.position.set(0, 0.34, -0.74);
  group.add(lcd);
  parts.push({
    object: lcd,
    basePos: lcd.position.clone(),
    explodeOffset: new THREE.Vector3(0, 0.72, -0.15),
    inspectable: true,
  });

  // 4. Solar panel strip
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x2c1b18, roughness: 0.22, metalness: 0.65 });
  const solar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.16), solarMat);
  solar.position.set(0.32, 0.345, -1.08);
  group.add(solar);
  parts.push({
    object: solar,
    basePos: solar.position.clone(),
    explodeOffset: new THREE.Vector3(0.25, 0.65, -0.2),
    inspectable: true,
  });

  // 5. Directional D-pad ring
  const dpadMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.85 });
  const dpad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 24), dpadMat);
  dpad.position.set(0, 0.35, -0.22);
  dpad.castShadow = true;
  group.add(dpad);
  parts.push({
    object: dpad,
    basePos: dpad.position.clone(),
    explodeOffset: new THREE.Vector3(0, 0.78, 0),
    inspectable: true,
  });

  // 6. InstancedMesh keypad buttons (24 keys > 20 repeated items)
  const keyGeo = new THREE.BoxGeometry(0.16, 0.045, 0.11);
  const keyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.15 });
  const keyCount = 24;
  const keysMesh = new THREE.InstancedMesh(keyGeo, keyMat, keyCount);
  keysMesh.castShadow = true;
  const dummy = new THREE.Object3D();
  const keyColor = new THREE.Color();
  let idx = 0;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      const x = -0.42 + col * 0.28;
      const z = 0.06 + row * 0.19;
      dummy.position.set(x, 0.35, z);
      dummy.updateMatrix();
      keysMesh.setMatrixAt(idx, dummy.matrix);
      if (row === 5 && col === 3) keyColor.setHex(0x16a6a1);
      else if (row === 0 && col >= 2) keyColor.setHex(0xa855f7);
      else keyColor.setHex(0x334155);
      keysMesh.setColorAt(idx, keyColor);
      idx++;
    }
  }
  keysMesh.instanceMatrix.needsUpdate = true;
  if (keysMesh.instanceColor) keysMesh.instanceColor.needsUpdate = true;
  keysMesh.computeBoundingSphere();
  group.add(keysMesh);
  parts.push({
    object: keysMesh,
    basePos: keysMesh.position.clone(),
    explodeOffset: new THREE.Vector3(0, 0.62, 0.12),
    inspectable: true,
  });

  // 7. Bottom rubber pads (4 corners)
  const padGroup = new THREE.Group();
  const padMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.02 });
  const padGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.03, 16);
  [
    [-0.56, 0.015, -1.05],
    [0.56, 0.015, -1.05],
    [-0.56, 0.015, 1.05],
    [0.56, 0.015, 1.05],
  ].forEach(([x, y, z]) => {
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, y, z);
    padGroup.add(pad);
  });
  group.add(padGroup);
  parts.push({ object: padGroup, basePos: padGroup.position.clone(), explodeOffset: new THREE.Vector3(0, -0.2, 0) });

  return { group, parts };
}

function buildArduinoGroup(maxAniso: number): { group: THREE.Group; parts: PartEntry[] } {
  const group = new THREE.Group();
  const parts: PartEntry[] = [];

  // 1. Beveled PCB Board with silkscreen CanvasTexture
  const pcbTex = createPcbTexture();
  pcbTex.anisotropy = maxAniso;
  const pcbShape = createRoundedPlateShape(2.4, 1.75, 0.08);
  const pcbGeo = new THREE.ExtrudeGeometry(pcbShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  pcbGeo.rotateX(-Math.PI / 2);
  const pcbMat = new THREE.MeshStandardMaterial({
    color: 0x0d5c87,
    roughness: 0.45,
    metalness: 0.25,
  });
  const pcb = new THREE.Mesh(pcbGeo, pcbMat);
  pcb.position.set(0, 0.08, 0);
  pcb.castShadow = true;
  pcb.receiveShadow = true;
  group.add(pcb);

  const silkPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.65),
    new THREE.MeshStandardMaterial({
      map: pcbTex,
      roughness: 0.4,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  silkPlate.rotation.x = -Math.PI / 2;
  silkPlate.position.set(0, 0.172, 0);
  pcb.add(silkPlate);
  parts.push({ object: pcb, basePos: pcb.position.clone(), explodeOffset: new THREE.Vector3(0, 0, 0) });

  // 2. Brushed Steel USB-B Connector
  const usbMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.92 });
  const usb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.44), usbMat);
  usb.position.set(-1.05, 0.35, -0.35);
  usb.castShadow = true;
  group.add(usb);
  parts.push({
    object: usb,
    basePos: usb.position.clone(),
    explodeOffset: new THREE.Vector3(-0.45, 0.42, 0),
    inspectable: true,
  });

  // 3. Cylindrical DC Power Barrel Jack (LatheGeometry)
  const jackPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.16, 0),
    new THREE.Vector2(0.16, 0.38),
    new THREE.Vector2(0.08, 0.38),
    new THREE.Vector2(0.08, 0.12),
    new THREE.Vector2(0, 0.12),
  ];
  const jackGeo = new THREE.LatheGeometry(jackPts, 24);
  jackGeo.rotateZ(Math.PI / 2);
  const jackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.1 });
  const jack = new THREE.Mesh(jackGeo, jackMat);
  jack.position.set(-0.88, 0.3, 0.48);
  jack.castShadow = true;
  group.add(jack);
  parts.push({
    object: jack,
    basePos: jack.position.clone(),
    explodeOffset: new THREE.Vector3(-0.35, 0.38, 0.25),
    inspectable: true,
  });

  // 4. ATmega328P DIP Chip
  const icMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.15 });
  const ic = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.28), icMat);
  ic.position.set(0.28, 0.24, 0.22);
  ic.castShadow = true;
  group.add(ic);
  parts.push({
    object: ic,
    basePos: ic.position.clone(),
    explodeOffset: new THREE.Vector3(0, 0.6, 0),
    inspectable: true,
  });

  // 5. InstancedMesh Gold Pin Headers (28 pins > 20 repeated items)
  const pinGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8);
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.92 });
  const pins = new THREE.InstancedMesh(pinGeo, pinMat, 28);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 14; i++) {
    dummy.position.set(-0.45 + i * 0.11, 0.26, -0.74);
    dummy.updateMatrix();
    pins.setMatrixAt(i, dummy.matrix);

    dummy.position.set(-0.45 + i * 0.11, 0.26, 0.74);
    dummy.updateMatrix();
    pins.setMatrixAt(14 + i, dummy.matrix);
  }
  pins.instanceMatrix.needsUpdate = true;
  pins.computeBoundingSphere();
  group.add(pins);
  parts.push({
    object: pins,
    basePos: pins.position.clone(),
    explodeOffset: new THREE.Vector3(0, 0.55, 0),
    inspectable: true,
  });

  // 6. HC-SR04 Ultrasonic Sensor Module Mounted Above
  const sensorGroup = new THREE.Group();
  const sBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.05, 0.52),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, metalness: 0.25 })
  );
  sensorGroup.add(sBoard);

  const cupMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.9 });
  [-0.34, 0.34].forEach((x) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 24), cupMat);
    cup.position.set(x, 0.16, 0);
    cup.castShadow = true;
    sensorGroup.add(cup);
  });
  sensorGroup.position.set(0.35, 0.62, -0.2);
  group.add(sensorGroup);
  parts.push({
    object: sensorGroup,
    basePos: sensorGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0.2, 0.85, -0.1),
    inspectable: true,
  });

  return { group, parts };
}

function buildCaliperGroup(maxAniso: number): { group: THREE.Group; parts: PartEntry[] } {
  const group = new THREE.Group();
  const parts: PartEntry[] = [];

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.82 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.9 });

  // 1. Main graduated beam + CanvasTexture millimeter markings
  const scaleTex = createCaliperScaleTexture();
  scaleTex.anisotropy = maxAniso;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.36), steelMat);
  beam.position.set(0, 0.42, 0);
  beam.castShadow = true;
  group.add(beam);

  const scaleDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.32),
    new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.3,
      metalness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  scaleDecal.rotation.x = -Math.PI / 2;
  scaleDecal.position.set(0, 0.462, 0);
  beam.add(scaleDecal);
  parts.push({ object: beam, basePos: beam.position.clone(), explodeOffset: new THREE.Vector3(0, 0, 0) });

  // 2. Fixed Jaw (Beveled ExtrudeGeometry)
  const jawShape = new THREE.Shape();
  jawShape.moveTo(0, 0);
  jawShape.lineTo(0.32, 0);
  jawShape.lineTo(0.32, 0.95);
  jawShape.lineTo(0.08, 0.95);
  jawShape.lineTo(0, 0.42);
  jawShape.closePath();
  const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  jawGeo.rotateX(Math.PI / 2);
  const fixedJaw = new THREE.Mesh(jawGeo, steelMat);
  fixedJaw.position.set(-1.7, 0.46, 0.18);
  fixedJaw.castShadow = true;
  group.add(fixedJaw);
  parts.push({
    object: fixedJaw,
    basePos: fixedJaw.position.clone(),
    explodeOffset: new THREE.Vector3(-0.4, 0.35, 0),
    inspectable: true,
  });

  // 3. Sliding Vernier Carriage + Movable Jaw
  const carriageGroup = new THREE.Group();
  const sliderBody = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.44), darkSteelMat);
  carriageGroup.add(sliderBody);

  const movableJaw = new THREE.Mesh(jawGeo.clone(), steelMat);
  movableJaw.scale.x = -1;
  movableJaw.position.set(0.3, 0.04, 0.18);
  carriageGroup.add(movableJaw);

  carriageGroup.position.set(-0.55, 0.44, 0);
  carriageGroup.castShadow = true;
  group.add(carriageGroup);
  parts.push({
    object: carriageGroup,
    basePos: carriageGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0.55, 0.45, 0.2),
    inspectable: true,
  });

  // 4. Knurled Thumb Roller + Brass Locking Screw
  const screwGroup = new THREE.Group();
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 16), brassMat);
  screwGroup.add(screw);
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 20), steelMat);
  roller.rotation.x = Math.PI / 2;
  roller.position.set(0.18, -0.05, 0.22);
  screwGroup.add(roller);
  screwGroup.position.set(-0.55, 0.56, -0.15);
  group.add(screwGroup);
  parts.push({
    object: screwGroup,
    basePos: screwGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0.55, 0.85, -0.15),
    inspectable: true,
  });

  // 5. Stainless Depth Rod
  const depthRod = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.03, 0.05), steelMat);
  depthRod.position.set(1.35, 0.4, 0);
  group.add(depthRod);
  parts.push({
    object: depthRod,
    basePos: depthRod.position.clone(),
    explodeOffset: new THREE.Vector3(0.65, 0.18, 0),
    inspectable: true,
  });

  return { group, parts };
}

export default function ThreeInspectorPage() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedModel, setSelectedModel] = useState<ModelId>('calculator');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [conditionMode, setConditionMode] = useState<ConditionMode>('original');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const stateRef = useRef({
    selectedModel: 'calculator' as ModelId,
    explodeAmount: 0,
    conditionMode: 'original' as ConditionMode,
    pendingPreset: null as CameraPreset | null,
    rebuildNeeded: false,
    requestRender: () => {},
  });

  useEffect(() => {
    stateRef.current.selectedModel = selectedModel;
    stateRef.current.rebuildNeeded = true;
    stateRef.current.requestRender();
  }, [selectedModel]);

  useEffect(() => {
    stateRef.current.explodeAmount = explodeAmount;
    stateRef.current.requestRender();
  }, [explodeAmount]);

  useEffect(() => {
    stateRef.current.conditionMode = conditionMode;
    stateRef.current.requestRender();
  }, [conditionMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = 0x080716;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.045);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 60);
    camera.position.set(...CAMERA_PRESETS.hero.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI * 0.49;

    // 3-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.2);
    keyLight.position.set(4.5, 6.5, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -3.2;
    keyLight.shadow.camera.right = 3.2;
    keyLight.shadow.camera.top = 3.2;
    keyLight.shadow.camera.bottom = -3.2;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-4.5, 3.0, -4.5);
    scene.add(rimLight);

    // Studio floor + soft radial contact shadow
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0f0d24, roughness: 0.88, metalness: 0.12 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    const contactTex = createContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    scene.add(contactShadow);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let currentGroup: THREE.Group | null = null;
    let currentParts: PartEntry[] = [];
    let currentExplode = 0;

    const loadModel = (id: ModelId) => {
      if (currentGroup) {
        scene.remove(currentGroup);
        currentGroup.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else if (mesh.material) mesh.material.dispose();
        });
      }
      const built =
        id === 'arduino'
          ? buildArduinoGroup(maxAniso)
          : id === 'caliper'
          ? buildCaliperGroup(maxAniso)
          : buildCalculatorGroup(maxAniso);
      currentGroup = built.group;
      currentParts = built.parts;
      scene.add(currentGroup);
    };

    loadModel(stateRef.current.selectedModel);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (stateRef.current.rebuildNeeded) {
          stateRef.current.rebuildNeeded = false;
          loadModel(stateRef.current.selectedModel);
        }

        // Smooth exploded view interpolation
        const targetExp = stateRef.current.explodeAmount;
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExp, 9, dt);
        for (const p of currentParts) {
          p.object.position.copy(p.basePos).addScaledVector(p.explodeOffset, currentExplode);
          if (p.inspectable) {
            p.object.traverse((child) => {
              const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
              if (m && m.emissive) {
                if (stateRef.current.conditionMode === 'inspect') {
                  m.emissive.setHex(0x16a6a1);
                  m.emissiveIntensity = 0.22;
                } else {
                  m.emissive.setHex(0x000000);
                  m.emissiveIntensity = 0;
                }
              }
            });
          }
        }

        // Smooth camera preset transition
        let animatingCam = false;
        if (stateRef.current.pendingPreset) {
          const preset = CAMERA_PRESETS[stateRef.current.pendingPreset];
          _dampTarget.set(...preset.pos);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _dampTarget.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _dampTarget.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _dampTarget.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, preset.target[0], 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, preset.target[1], 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, preset.target[2], 7, dt);
          if (camera.position.distanceTo(_dampTarget) < 0.02) {
            stateRef.current.pendingPreset = null;
          } else {
            animatingCam = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          const stillExploding = Math.abs(currentExplode - targetExp) > 0.004;
          if (renderDirty || stillExploding || animatingCam) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    stateRef.current.requestRender = requestRender;

    const onControlStart = () => {
      stateRef.current.pendingPreset = null;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      envTex.dispose();
      contactTex.dispose();
      if (currentGroup) {
        currentGroup.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else if (mesh.material) mesh.material.dispose();
        });
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handlePresetClick = (preset: CameraPreset) => {
    setCameraPreset(preset);
    stateRef.current.pendingPreset = preset;
    stateRef.current.requestRender();
  };

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#080716] select-none z-50">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal Top-Left Navigation & Title Badge */}
      <div className="fixed top-4 left-4 z-20 flex items-center gap-2.5">
        <Link
          to="/borrow"
          className="px-3.5 py-2 rounded-xl bg-[#110e28] border border-purple-400/35 text-xs font-bold text-white hover:bg-purple-600 flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to RE:SOURCE
        </Link>
        <div className="px-3.5 py-2 rounded-xl bg-[#110e28] border border-teal-400/30 text-xs text-slate-200 hidden sm:flex items-center gap-2">
          <Layers className="w-3.5 h-3.5 text-teal-300" />
          <span className="font-bold text-white">3D Kit Condition Twin</span>
          <span className="text-slate-400">· Drag to Orbit · Scroll to Zoom</span>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className="fixed left-1/2 bottom-4 z-20 transition-transform duration-300"
        style={{
          transform: `translate(-50%, ${dockCollapsed ? 'calc(100% + 16px)' : '0px'})`,
          width: 'min(920px, 94vw)',
        }}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="px-3 py-1 rounded-full bg-[#12102c] border border-purple-400/35 text-[11px] font-bold text-purple-200 hover:text-white flex items-center gap-1"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Show 3D Controls (H)
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Hide Controls (H)
              </>
            )}
          </button>
        </div>

        <div className="rounded-2xl bg-[#110f29]/95 border border-purple-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Model Switcher */}
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'calculator', label: 'Calculator' },
                { id: 'arduino', label: 'Arduino + Sensor' },
                { id: 'caliper', label: 'Vernier Caliper' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModel(m.id)}
                className={`px-3 py-1.5 rounded-xl font-bold transition ${
                  selectedModel === m.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-[#1c183f] text-slate-300 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Exploded View Slider */}
          <div className="flex items-center gap-2 min-w-[170px]">
            <span className="text-slate-300 font-semibold whitespace-nowrap">Explode</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={explodeAmount}
              onChange={(e) => setExplodeAmount(Number(e.target.value))}
              className="w-28 accent-teal-400"
              aria-label="Exploded View"
            />
            <span className="text-teal-300 font-mono-num w-9">{Math.round(explodeAmount * 100)}%</span>
          </div>

          {/* Condition Highlight & Camera Views */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setConditionMode((c) => (c === 'original' ? 'inspect' : 'original'))}
              className={`px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 border ${
                conditionMode === 'inspect'
                  ? 'bg-teal-500 text-slate-950 border-teal-300'
                  : 'bg-[#1c183f] text-teal-200 border-teal-400/30'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              {conditionMode === 'inspect' ? 'Checkpoints On' : 'Checkpoints'}
            </button>

            {(['hero', 'top', 'side'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handlePresetClick(preset)}
                className={`px-2.5 py-1.5 rounded-xl font-semibold capitalize ${
                  cameraPreset === preset
                    ? 'bg-teal-500/25 text-teal-200 border border-teal-400/45'
                    : 'bg-[#1c183f] text-slate-300 hover:text-white'
                }`}
              >
                {preset}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setExplodeAmount(0);
                setConditionMode('original');
                handlePresetClick('hero');
              }}
              className="p-1.5 rounded-xl bg-[#1c183f] text-slate-300 hover:text-white"
              title="Reset View"
              aria-label="Reset View"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Floating Re-open Pill when Dock is Collapsed */}
      {dockCollapsed && (
        <button
          type="button"
          onClick={() => setDockCollapsed(false)}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full bg-[#12102c] border border-purple-400/40 text-xs font-bold text-white flex items-center gap-1.5"
        >
          <ChevronUp className="w-4 h-4 text-teal-300" /> Show 3D Controls
        </button>
      )}
    </div>
  );
}
