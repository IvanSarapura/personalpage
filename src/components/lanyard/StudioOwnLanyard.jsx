import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, useGLTF } from '@react-three/drei';
import {
  CuboidCollider,
  Physics,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
} from '@react-three/rapier';
import { createRibbonFromReference } from './ribbonGeometry.js';
import { createLanyardPhysics } from './lanyardPhysics.js';
import { createDragController } from './lanyardDrag.js';
import { createReleasePose, entranceAngularVelocity } from './releasePose.js';
import { badgeMotion, suspension } from './suspensionConfig.js';
import { sceneCamera } from './sceneCamera.js';

const modelUrl = `${import.meta.env.BASE_URL}lanyard/models/Lanyard_Reference.glb`;
const entranceHeight = 2.2;

class SceneError extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="lanyard-message">No se pudo cargar la credencial 3D.</p>
    ) : (
      this.props.children
    );
  }
}

function useModel() {
  const { scene } = useGLTF(modelUrl);
  const data = useMemo(() => {
    const model = scene.clone(true);
    const fabricMaterials = new Map();
    model.traverse((object) => {
      if (!object.isMesh) return;
      const adapt = (material) => {
        if (!material.name.startsWith('M_Strap_')) return material;
        if (!fabricMaterials.has(material)) {
          const copy = material.clone();
          if (copy.isMeshPhysicalMaterial) copy.sheen = 0.08;
          if (copy.name === 'M_Strap_Fabric.001') copy.color.setRGB(0.006, 0.006, 0.007);
          if (copy.name === 'M_Strap_EXPORT_Fabric') {
            // Balance the curved hook fabric against the printed strap while
            // retaining a subtle textile highlight.
            copy.color.multiplyScalar(0.5);
            if (copy.isMeshPhysicalMaterial) {
              copy.specularIntensity *= 0.75;
              copy.sheen = 0.06;
            }
          }
          fabricMaterials.set(material, copy);
        }
        return fabricMaterials.get(material);
      };
      object.material = Array.isArray(object.material)
        ? object.material.map(adapt)
        : adapt(object.material);
    });
    model.updateMatrixWorld(true);
    const ribbon = createRibbonFromReference(model);
    const center = ribbon.centers[Math.floor(ribbon.centers.length / 2)].clone();
    const support = ribbon.root.localToWorld(center);
    const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) => {
      const node = model.getObjectByName(name);
      if (!node) throw new Error(`Falta ${name}`);
      return model.worldToLocal(node.getWorldPosition(new THREE.Vector3())).toArray();
    });
    const centerJoin = model.getObjectByName('Strap_Join');
    if (!centerJoin) throw new Error('Falta Strap_Join');
    const terminalJoin = model.worldToLocal(centerJoin.getWorldPosition(new THREE.Vector3()));
    const card = model.getObjectByName('SM_Card');
    const core = model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName('SM_Core.001'));
    if (!card?.isMesh || !card.material?.isMeshStandardMaterial || !card.material.map || !core)
      throw new Error('Falta tarjeta o pivote');
    // Preserve imported maps, UV transforms and material properties while
    // matching the previous scene's reflective card finish.
    const cardMaterial = card.material.isMeshPhysicalMaterial
      ? card.material.clone()
      : THREE.MeshStandardMaterial.prototype.copy.call(
          new THREE.MeshPhysicalMaterial(),
          card.material,
        );
    cardMaterial.defines.PHYSICAL = '';
    cardMaterial.clearcoat = 1;
    cardMaterial.clearcoatRoughness = 0.15;
    cardMaterial.roughness = 0.3;
    cardMaterial.metalness = 0.5;
    card.material = cardMaterial;
    const box = new THREE.Box3().setFromObject(card);
    const boxCenter = box.getCenter(new THREE.Vector3());
    const boxSize = box.getSize(new THREE.Vector3());
    return {
      model,
      ribbon,
      support,
      release: createReleasePose(support, -0.48, entranceHeight),
      joins,
      terminalJoin,
      core,
      coreRotation: core.quaternion.clone(),
      boxCenter,
      boxSize,
      fabricMaterials,
      cardMaterial,
    };
  }, [scene]);
  useEffect(
    () => () => {
      data.ribbon.dispose();
      data.fabricMaterials.forEach((material) => material.dispose());
      data.cardMaterial.dispose();
    },
    [data],
  );
  return data;
}

function Badge({ flipped, onFlip, reduced }) {
  const data = useModel();
  const badge = useRef();
  const anchor = useRef();
  const chain = useRef(null);
  const { world, rapier } = useRapier();
  const drag = useRef(null);
  const canvas = useThree((state) => state.gl.domElement);
  const scratch = useMemo(
    () => ({
      plane: new THREE.Plane(),
      target: new THREE.Vector3(),
      point: new THREE.Vector3(),
      ray: new THREE.Raycaster(),
      cameraDirection: new THREE.Vector3(),
      turn: new THREE.Quaternion(),
      axis: new THREE.Vector3(0, 1, 0),
      angle: 0,
    }),
    [],
  );
  const applyDrag = useMemo(() => createDragController(data.ribbon.restLength * 0.26), [data]);
  const upperStrip = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    const uv = new Float32Array([0, 0, 1, 0, 0, 2, 1, 2]);
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute('uv1', new THREE.BufferAttribute(uv.slice(), 2));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    const reference = data.ribbon.pieces.find(
      (piece) => piece.mesh.material.name === 'M_Strap_EXPORT_Front',
    );
    const material = reference.mesh.material.clone();
    material.side = THREE.DoubleSide;
    return { geometry, material };
  }, [data]);
  useEffect(
    () => () => {
      upperStrip.geometry.dispose();
      upperStrip.material.dispose();
    },
    [upperStrip],
  );
  useEffect(() => {
    if (reduced) return undefined;
    data.model.updateWorldMatrix(true, true);
    const points = Array.from({ length: 17 }, (_, index) =>
      data.ribbon.root.localToWorld(data.ribbon.centers[index * 11].clone()),
    );
    const physics = createLanyardPhysics({
      world,
      rapier,
      badge: badge.current,
      anchor: anchor.current,
      points,
      joins: data.joins.map((value) => new THREE.Vector3().fromArray(value)),
      entranceHeight,
      upperElastic: true,
      terminalJoin: data.terminalJoin,
    });
    chain.current = physics;
    return () => {
      chain.current = null;
      physics.dispose();
    };
  }, [data, world, rapier, reduced]);
  useEffect(() => {
    const release = () => {
      drag.current = null;
      canvas.style.cursor = '';
    };
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('blur', release);
      canvas.style.cursor = '';
    };
  }, [canvas]);
  useBeforePhysicsStep(() => {
    chain.current?.advanceEntrance(1 / 60);
    chain.current?.advanceTerminalOrientation(1 / 60, !drag.current);
    if (drag.current && badge.current && !reduced) {
      applyDrag(badge.current, drag.current.local, scratch.target, 1 / 60, drag.current.maxY);
    }
  });
  useFrame(({ camera, pointer }, delta) => {
    const targetAngle = flipped ? -Math.PI : 0;
    scratch.angle = reduced
      ? targetAngle
      : THREE.MathUtils.damp(scratch.angle, targetAngle, 8, Math.min(delta, 0.05));
    data.core.quaternion
      .copy(scratch.turn.setFromAxisAngle(scratch.axis, scratch.angle))
      .multiply(data.coreRotation);
    if (!badge.current) return;
    if (drag.current && !reduced) {
      scratch.ray.setFromCamera(pointer, camera);
      scratch.ray.ray.intersectPlane(scratch.plane, scratch.target);
    }
    data.ribbon.root.updateWorldMatrix(true, false);
    if (anchor.current && (chain.current || reduced)) {
      const top = anchor.current.translation();
      const bottom = chain.current ? chain.current.upperSupport.translation() : data.support;
      const position = upperStrip.geometry.getAttribute('position');
      position.setXYZ(0, bottom.x - 0.04, bottom.y, bottom.z);
      position.setXYZ(1, bottom.x + 0.04, bottom.y, bottom.z);
      position.setXYZ(2, top.x - 0.04, top.y + suspension.restLength, top.z);
      position.setXYZ(3, top.x + 0.04, top.y + suspension.restLength, top.z);
      position.needsUpdate = true;
      upperStrip.geometry.computeVertexNormals();
    }
    if (chain.current) {
      const points = chain.current.sample().map((point) => data.ribbon.root.worldToLocal(point));
      // The visual badge is interpolated by R3F, while Rapier samples fixed-step positions.
      points[0].copy(data.ribbon.centers[0]);
      points[16].copy(data.ribbon.centers[176]);
      data.ribbon.update({ physicalPoints: points });
    }
  });
  const release = (event) => {
    if (event.target.hasPointerCapture?.(event.pointerId))
      event.target.releasePointerCapture(event.pointerId);
    const start = drag.current;
    drag.current = null;
    canvas.style.cursor = '';
    if (start && !start.moved && event.type === 'pointerup') onFlip();
  };
  return (
    <>
      <mesh geometry={upperStrip.geometry} material={upperStrip.material} frustumCulled={false} />
      <RigidBody
        ref={anchor}
        type={reduced ? 'fixed' : 'kinematicPosition'}
        position={[data.support.x, data.support.y + (reduced ? 0 : entranceHeight), data.support.z]}
        colliders={false}
      />
      <RigidBody
        ref={badge}
        type={reduced ? 'fixed' : 'dynamic'}
        position={reduced ? [0, 0, 0] : data.release.position.toArray()}
        quaternion={reduced ? [0, 0, 0, 1] : data.release.rotation.toArray()}
        colliders={false}
        linearDamping={badgeMotion.linearDamping}
        angularDamping={badgeMotion.angularDamping}
        angularVelocity={reduced ? [0, 0, 0] : entranceAngularVelocity}
      >
        <CuboidCollider
          args={[data.boxSize.x / 2, data.boxSize.y / 2, Math.max(data.boxSize.z / 2, 0.01)]}
          position={data.boxCenter.toArray()}
          mass={1}
        />
        <group
          onPointerOver={() => {
            canvas.style.cursor = 'grab';
          }}
          onPointerOut={() => {
            if (!drag.current) canvas.style.cursor = '';
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || event.object.name !== 'SM_Card') return;
            event.stopPropagation();
            const body = badge.current;
            const local = event.point
              .clone()
              .sub(body.translation())
              .applyQuaternion(new THREE.Quaternion().copy(body.rotation()).invert());
            event.camera.getWorldDirection(scratch.cameraDirection);
            scratch.plane.setFromNormalAndCoplanarPoint(scratch.cameraDirection, event.point);
            scratch.target.copy(event.point);
            drag.current = {
              local,
              x: event.clientX,
              y: event.clientY,
              maxY: local.y + 0.15,
              moved: false,
            };
            event.target.setPointerCapture(event.pointerId);
            canvas.style.cursor = 'grabbing';
          }}
          onPointerMove={(event) => {
            if (
              drag.current &&
              Math.hypot(event.clientX - drag.current.x, event.clientY - drag.current.y) > 8
            )
              drag.current.moved = true;
          }}
          onPointerUp={release}
          onPointerCancel={(event) => {
            drag.current = null;
            release(event);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            canvas.style.cursor = '';
          }}
        >
          <primitive object={data.model} />
        </group>
      </RigidBody>
    </>
  );
}

function WatchContext({ onUnavailable }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const lost = (event) => {
      event.preventDefault();
      onUnavailable();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [canvas, onUnavailable]);
  return null;
}

export default function StudioOwnLanyard() {
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [failed, setFailed] = useState(false);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => {
      setReduced(query.matches);
      setReady(true);
    };
    change();
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return (
    <div className="lanyard-scene">
      {ready &&
        (failed ? (
          <p className="lanyard-message" role="status">
            La credencial no está disponible en este navegador.
          </p>
        ) : (
          <SceneError>
            <Canvas
              aria-hidden="true"
              dpr={[1, 1.5]}
              camera={{ position: sceneCamera.position, fov: sceneCamera.fov }}
              onCreated={({ camera }) => camera.lookAt(...sceneCamera.target)}
              fallback="La credencial no está disponible en este navegador."
            >
              <ambientLight intensity={Math.PI} />
              <WatchContext onUnavailable={() => setFailed(true)} />
              <Suspense fallback={null}>
                <Physics interpolate gravity={[0, -9.81, 0]} timeStep={1 / 60}>
                  <Badge
                    reduced={reduced}
                    flipped={flipped}
                    onFlip={() => setFlipped((value) => !value)}
                  />
                </Physics>
                <Environment blur={0.75}>
                  <Lightformer
                    intensity={2}
                    position={[0, -1, 5]}
                    rotation={[0, 0, Math.PI / 3]}
                    scale={[100, 0.1, 1]}
                  />
                  <Lightformer
                    intensity={3}
                    position={[-1, -1, 1]}
                    rotation={[0, 0, Math.PI / 3]}
                    scale={[100, 0.1, 1]}
                  />
                  <Lightformer
                    intensity={3}
                    position={[1, 1, 1]}
                    rotation={[0, 0, Math.PI / 3]}
                    scale={[100, 0.1, 1]}
                  />
                  <Lightformer
                    intensity={10}
                    position={[-10, 0, 14]}
                    rotation={[0, Math.PI / 2, Math.PI / 3]}
                    scale={[100, 10, 1]}
                  />
                </Environment>
              </Suspense>
            </Canvas>
            <button
              type="button"
              className="lanyard-flip"
              onClick={() => setFlipped((value) => !value)}
            >
              {flipped ? 'Ver frente de la credencial' : 'Ver reverso de la credencial'}
            </button>
          </SceneError>
        ))}
    </div>
  );
}
