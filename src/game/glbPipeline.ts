import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { PITCH } from './constants.ts';

export interface LoadedGlbPlayerTemplate {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  filename: string;
}

export interface InstancedGlbPlayer {
  root: THREE.Object3D;
  mixer?: THREE.AnimationMixer;
  idleAction?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
}

const loader = new GLTFLoader();
const exporter = new GLTFExporter();

export async function loadPlayerGlbFromFile(file: File): Promise<LoadedGlbPlayerTemplate> {
  const buffer = await file.arrayBuffer();
  const gltf = await loader.parseAsync(buffer, '');

  const model = gltf.scene;
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Normalize athlete height to ~1.78m and ground feet at y = 0
  const targetHeight = 1.78;
  const scale = size.y > 0.001 ? targetHeight / size.y : 1;
  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  model.position.y -= scaledBox.min.y;

  model.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return {
    scene: model,
    animations: gltf.animations ?? [],
    filename: file.name,
  };
}

export function instantiateGlbPlayer(
  template: LoadedGlbPlayerTemplate,
  kitTintHex?: number
): InstancedGlbPlayer {
  const clone = SkeletonUtils.clone(template.scene);

  if (kitTintHex !== undefined) {
    const tint = new THREE.Color(kitTintHex);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const nameLower = mesh.name.toLowerCase();
        // Tint jersey/shirt/kit meshes if named, or clone material safely for team differentiation
        if (
          nameLower.includes('jersey') ||
          nameLower.includes('shirt') ||
          nameLower.includes('torso') ||
          nameLower.includes('kit')
        ) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              const cm = m.clone();
              if ('color' in cm && cm.color instanceof THREE.Color) cm.color.copy(tint);
              return cm;
            });
          } else if (mesh.material) {
            const cm = mesh.material.clone();
            if ('color' in cm && cm.color instanceof THREE.Color) cm.color.copy(tint);
            mesh.material = cm;
          }
        }
      }
    });
  }

  let mixer: THREE.AnimationMixer | undefined;
  let idleAction: THREE.AnimationAction | undefined;
  let runAction: THREE.AnimationAction | undefined;

  if (template.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clone);
    const clips = template.animations;
    const idleClip =
      clips.find((c) => /idle|stand|breath/i.test(c.name)) ?? clips[0];
    const runClip =
      clips.find((c) => /run|sprint|jog|walk/i.test(c.name)) ??
      (clips.length > 1 ? clips[1] : clips[0]);

    if (idleClip) {
      idleAction = mixer.clipAction(idleClip);
      idleAction.play();
      idleAction.setEffectiveWeight(1);
    }
    if (runClip && runClip !== idleClip) {
      runAction = mixer.clipAction(runClip);
      runAction.play();
      runAction.setEffectiveWeight(0);
    }
  }

  return { root: clone, mixer, idleAction, runAction };
}

export async function loadBallGlbFromFile(file: File): Promise<THREE.Object3D> {
  const buffer = await file.arrayBuffer();
  const gltf = await loader.parseAsync(buffer, '');
  const model = gltf.scene;
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z);
  const targetDiameter = PITCH.BALL_RADIUS * 2;
  const scale = maxDim > 0.0001 ? targetDiameter / maxDim : 1;
  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  scaledBox.getCenter(center);
  model.position.sub(center);

  model.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  const wrapper = new THREE.Group();
  wrapper.add(model);
  return wrapper;
}

export function exportObjectAsGlb(object: THREE.Object3D, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    exporter.parse(
      object,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve();
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}
