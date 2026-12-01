import * as THREE from 'three';
import { Component, Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, extend, useThree, useFrame } from '@react-three/fiber';
import { useGLTF, useTexture, Environment, Lightformer } from '@react-three/drei';
import {
  BallCollider,
  CuboidCollider,
  Physics,
  RigidBody,
  useRopeJoint,
  useSphericalJoint,
} from '@react-three/rapier';
import { MeshLineGeometry, MeshLineMaterial } from 'meshline';

extend({ MeshLineGeometry, MeshLineMaterial });
const assetBase = import.meta.env.BASE_URL + 'studio/';
const modelUrl = assetBase + 'tag.glb';
const textureUrl = assetBase + 'band.jpg';

function stabilizeRibbonEndpoints(shader) {
  // MeshLine duplicates endpoint coordinates in its geometry. Comparing those
  // coordinates avoids precision-dependent equality checks after projection.
  shader.vertexShader = shader.vertexShader
    .replace('nextP == currentP', 'all(equal(next, position))')
    .replace('prevP == currentP', 'all(equal(previous, position))');
}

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

export default function StudioLanyard() {
  const [reduced, setReduced] = useState(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setReduced(query.matches);
      setReady(true);
    };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return (
    <div className="lanyard-scene">
      {!ready ? null : failed ? (
        <p className="lanyard-message" role="status">
          La credencial no está disponible en este navegador.
        </p>
      ) : (
        <SceneError>
          <Canvas
            aria-hidden="true"
            dpr={[1, 1.5]}
            camera={{ position: [0, 0, 13], fov: 27 }}
            fallback="La credencial no está disponible en este navegador."
          >
            <ambientLight intensity={Math.PI} />
            <ResponsiveCamera />
            <WatchContext onUnavailable={() => setFailed(true)} />
            <Suspense fallback={null}>
              {reduced ? (
                <StaticBadge flipped={flipped} onFlip={() => setFlipped((value) => !value)} />
              ) : (
                <Physics interpolate gravity={[0, -40, 0]} timeStep={1 / 60}>
                  <Band flipped={flipped} onFlip={() => setFlipped((value) => !value)} />
                </Physics>
              )}
              <Environment blur={0.75}>
                <Lightformer
                  intensity={2}
                  color="white"
                  position={[0, -1, 5]}
                  rotation={[0, 0, Math.PI / 3]}
                  scale={[100, 0.1, 1]}
                />
                <Lightformer
                  intensity={3}
                  color="white"
                  position={[-1, -1, 1]}
                  rotation={[0, 0, Math.PI / 3]}
                  scale={[100, 0.1, 1]}
                />
                <Lightformer
                  intensity={3}
                  color="white"
                  position={[1, 1, 1]}
                  rotation={[0, 0, Math.PI / 3]}
                  scale={[100, 0.1, 1]}
                />
                <Lightformer
                  intensity={10}
                  color="white"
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
      )}
    </div>
  );
}

function ResponsiveCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    camera.fov = size.width >= 768 && size.height >= 600 ? 20 : 23;
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function WatchContext({ onUnavailable }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const onLost = (event) => {
      event.preventDefault();
      onUnavailable();
    };
    canvas.addEventListener('webglcontextlost', onLost);
    return () => canvas.removeEventListener('webglcontextlost', onLost);
  }, [canvas, onUnavailable]);
  return null;
}

function StaticBadge({ flipped, onFlip }) {
  const { nodes, materials } = useGLTF(modelUrl);
  return (
    <group onClick={onFlip}>
      <group scale={2.25} position={[0, -1.2, -0.05]}>
        <mesh geometry={nodes.clip.geometry} material={materials.metal} />
      </group>
      <group rotation={[0, flipped ? -Math.PI : 0, 0]}>
        <group scale={2.25} position={[0, -1.2, -0.05]}>
          <mesh geometry={nodes.card.geometry}>
            <meshPhysicalMaterial
              map={materials.base.map}
              clearcoat={1}
              clearcoatRoughness={0.15}
              roughness={0.3}
              metalness={0.5}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={nodes.clamp.geometry} material={materials.metal} />
        </group>
      </group>
    </group>
  );
}

function Band({ flipped, onFlip }) {
  const anchor = useRef(null);
  const first = useRef(null);
  const second = useRef(null);
  const third = useRef(null);
  const badge = useRef(null);
  const badgeVisual = useRef(null);
  const clip = useRef(null);
  const ribbon = useRef(null);
  const backRibbon = useRef(null);
  const pointerStart = useRef(null);
  const [grabOffset, setGrabOffset] = useState(null);
  const [isHovered, setHovered] = useState(false);
  const [{ path, target, direction, angular, rotation, smooth, backPoints }] = useState(() => ({
    path: new THREE.CatmullRomCurve3(Array.from({ length: 4 }, () => new THREE.Vector3())),
    target: new THREE.Vector3(),
    direction: new THREE.Vector3(),
    angular: new THREE.Vector3(),
    rotation: new THREE.Quaternion(),
    smooth: [new THREE.Vector3(), new THREE.Vector3()],
    backPoints: Array.from({ length: 33 }, () => new THREE.Vector3()),
  }));
  const initialized = useRef(false);
  const [backWidths] = useState(() => new Float32Array(33));
  const [backWidth] = useState(() => (position) => backWidths[Math.round(position * 32)]);
  const { nodes, materials } = useGLTF(modelUrl);
  const texture = useTexture(textureUrl);
  const { width, height } = useThree((state) => state.size);
  const canvas = useThree((state) => state.gl.domElement);
  useRopeJoint(anchor, first, [[0, 0, 0], [0, 0, 0], 1]);
  useRopeJoint(first, second, [[0, 0, 0], [0, 0, 0], 1]);
  useRopeJoint(second, third, [[0, 0, 0], [0, 0, 0], 1]);
  useSphericalJoint(third, badge, [
    [0, 0, 0],
    [0, 1.45, 0],
  ]);

  useEffect(() => {
    canvas.style.cursor = isHovered ? (grabOffset ? 'grabbing' : 'grab') : '';
    return () => {
      canvas.style.cursor = '';
    };
  }, [canvas, isHovered, grabOffset]);

  useFrame(({ camera, pointer }, delta) => {
    if (
      !anchor.current ||
      !first.current ||
      !second.current ||
      !third.current ||
      !badge.current ||
      !badgeVisual.current ||
      !clip.current ||
      !ribbon.current ||
      !backRibbon.current
    )
      return;
    if (grabOffset) {
      target.set(pointer.x, pointer.y, 0.5).unproject(camera);
      direction.copy(target).sub(camera.position).normalize();
      target.addScaledVector(direction, camera.position.length()).sub(grabOffset);
      for (const body of [anchor, first, second, third, badge]) body.current.wakeUp();
      badge.current.setNextKinematicTranslation(target);
    }
    const points = [first.current.translation(), second.current.translation()];
    if (!initialized.current) {
      smooth.forEach((point, i) => point.copy(points[i]));
      initialized.current = true;
    }
    smooth.forEach((point, i) => {
      const distance = THREE.MathUtils.clamp(point.distanceTo(points[i]), 0.1, 1);
      point.lerp(points[i], Math.min(1, delta * (10 + distance * 40)));
    });
    path.points[0].copy(third.current.translation());
    clip.current.position.copy(path.points[0]);
    path.points[1].copy(smooth[1]);
    path.points[2].copy(smooth[0]);
    path.points[3].copy(anchor.current.translation());
    const ribbonPoints = path.getPoints(32);
    // Keep the short section at the hook straight as the flexible ribbon bends.
    ribbonPoints[1].lerpVectors(ribbonPoints[0], ribbonPoints[3], 1 / 3);
    ribbonPoints[2].lerpVectors(ribbonPoints[0], ribbonPoints[3], 2 / 3);
    ribbonPoints.forEach((point) => {
      point.z += 0.4;
    });
    ribbon.current.geometry.setPoints(ribbonPoints);
    // Project both layers onto the same camera rays while retaining their depth separation.
    backPoints.forEach((point, index) => {
      const front = ribbonPoints[index];
      const scale = (camera.position.z - front.z + 0.8) / (camera.position.z - front.z);
      point.copy(front).sub(camera.position).multiplyScalar(scale).add(camera.position);
      backWidths[index] = scale;
    });
    backRibbon.current.geometry.setPoints(backPoints, backWidth);
    angular.copy(badge.current.angvel());
    rotation.copy(badge.current.rotation());
    badge.current.setAngvel(
      { x: angular.x, y: angular.y - rotation.y * 0.25, z: angular.z },
      false,
    );
    badgeVisual.current.rotation.y = THREE.MathUtils.damp(
      badgeVisual.current.rotation.y,
      flipped ? -Math.PI : 0,
      8,
      Math.min(delta, 0.1),
    );
  });
  path.curveType = 'chordal';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const body = { colliders: false, canSleep: true, angularDamping: 2, linearDamping: 2 };
  const release = (event) => {
    if (event.target.hasPointerCapture?.(event.pointerId))
      event.target.releasePointerCapture(event.pointerId);
    setGrabOffset(null);
  };
  return (
    <>
      <group position={[0, 4, 0]}>
        <RigidBody ref={anchor} {...body} type="fixed" />
        {[first, second, third].map((ref, index) => (
          <RigidBody key={index} ref={ref} {...body} position={[(index + 1) * 0.2, 0, 0]}>
            <BallCollider args={[0.1]} />
          </RigidBody>
        ))}
        <RigidBody
          ref={badge}
          {...body}
          position={[0.8, 0, 0]}
          type={grabOffset ? 'kinematicPosition' : 'dynamic'}
        >
          <CuboidCollider args={[0.8, 1.125, 0.01]} />
          <group ref={badgeVisual}>
            <group
              scale={2.25}
              position={[0, -1.2, -0.05]}
              onPointerOver={() => setHovered(true)}
              onPointerOut={() => setHovered(false)}
              onPointerMove={(event) => {
                const start = pointerStart.current;
                if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 8) {
                  start.moved = true;
                }
              }}
              onPointerUp={(event) => {
                const start = pointerStart.current;
                pointerStart.current = null;
                release(event);
                if (
                  start &&
                  !start.moved &&
                  Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8
                )
                  onFlip();
              }}
              onPointerCancel={(event) => {
                pointerStart.current = null;
                release(event);
              }}
              onLostPointerCapture={() => {
                pointerStart.current = null;
                setGrabOffset(null);
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                pointerStart.current = { x: event.clientX, y: event.clientY, moved: false };
                event.target.setPointerCapture(event.pointerId);
                setGrabOffset(
                  new THREE.Vector3().copy(event.point).sub(badge.current.translation()),
                );
              }}
            >
              <mesh geometry={nodes.card.geometry}>
                <meshPhysicalMaterial
                  map={materials.base.map}
                  map-anisotropy={16}
                  clearcoat={1}
                  clearcoatRoughness={0.15}
                  roughness={0.3}
                  metalness={0.5}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh geometry={nodes.clamp.geometry} material={materials.metal} />
            </group>
          </group>
        </RigidBody>
      </group>
      <group ref={clip}>
        <group scale={2.25} position={[0, -2.65, -0.05]}>
          <mesh
            geometry={nodes.clip.geometry}
            material={materials.metal}
            material-roughness={0.3}
          />
        </group>
      </group>
      <mesh ref={ribbon}>
        <meshLineGeometry />
        <meshLineMaterial
          color="white"
          depthTest
          onBeforeCompile={stabilizeRibbonEndpoints}
          resolution={[width, height]}
          useMap
          map={texture}
          repeat={[-3, 1]}
          lineWidth={1}
        />
      </mesh>
      <mesh ref={backRibbon}>
        <meshLineGeometry />
        <meshLineMaterial
          color="white"
          depthTest
          onBeforeCompile={stabilizeRibbonEndpoints}
          resolution={[width, height]}
          useMap
          map={texture}
          repeat={[-3, 1]}
          lineWidth={1}
        />
      </mesh>
    </>
  );
}
