import * as THREE from 'three';
import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, extend, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, useGLTF, useTexture } from '@react-three/drei';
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
const modelUrl = assetBase + 'MyVercelLanyard.glb';
const textureUrl = assetBase + 'band.jpg';
const modelScale = 2.25;
const modelOffset = [0, -1.2, -0.05];

function stabilizeRibbonEndpoints(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('nextP == currentP', 'all(equal(next, position))')
    .replace('prevP == currentP', 'all(equal(previous, position))');
}

function useLanyardModel() {
  const { scene } = useGLTF(modelUrl);
  const model = useMemo(() => {
    const clone = scene.clone(true);
    const card = clone.getObjectByName('SM_Card');
    if (!card?.isMesh || !card.material?.map)
      throw new Error('El modelo no contiene la tarjeta esperada');
    const material = new THREE.MeshPhysicalMaterial({
      map: card.material.map,
      clearcoat: 1,
      clearcoatRoughness: 0.15,
      roughness: 0.3,
      metalness: 0.5,
      side: THREE.DoubleSide,
    });
    card.material = material;
    return { scene: clone, material };
  }, [scene]);
  useEffect(() => () => model.material.dispose(), [model]);
  return model.scene;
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
                <StaticBadge />
              ) : (
                <Physics interpolate gravity={[0, -40, 0]} timeStep={1 / 60}>
                  <Band />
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

function StaticBadge() {
  const scene = useLanyardModel();
  return <primitive object={scene} scale={modelScale} position={modelOffset} />;
}

function Band() {
  const anchor = useRef(null);
  const first = useRef(null);
  const second = useRef(null);
  const third = useRef(null);
  const badge = useRef(null);
  const ribbon = useRef(null);
  const backRibbon = useRef(null);
  const [grabOffset, setGrabOffset] = useState(null);
  const [hovered, setHovered] = useState(false);
  const scene = useLanyardModel();
  const texture = useTexture(textureUrl);
  const { width, height } = useThree((state) => state.size);
  const canvas = useThree((state) => state.gl.domElement);
  const [{ curve, target, direction, angular, rotation, smooth, backPoints }] = useState(() => ({
    curve: new THREE.CatmullRomCurve3(Array.from({ length: 4 }, () => new THREE.Vector3())),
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
  const attachment = useMemo(() => {
    const anchorNode = scene.getObjectByName('Strap_Anchor');
    if (!anchorNode) throw new Error('El modelo no contiene Strap_Anchor');
    scene.updateWorldMatrix(true, true);
    const point = scene.worldToLocal(anchorNode.getWorldPosition(new THREE.Vector3()));
    point.multiplyScalar(modelScale).add(new THREE.Vector3(...modelOffset));
    return point.toArray();
  }, [scene]);

  useRopeJoint(anchor, first, [[0, 0, 0], [0, 0, 0], 1]);
  useRopeJoint(first, second, [[0, 0, 0], [0, 0, 0], 1]);
  useRopeJoint(second, third, [[0, 0, 0], [0, 0, 0], 1]);
  useSphericalJoint(third, badge, [[0, 0, 0], attachment]);

  useEffect(() => {
    canvas.style.cursor = hovered ? (grabOffset ? 'grabbing' : 'grab') : '';
    return () => {
      canvas.style.cursor = '';
    };
  }, [canvas, hovered, grabOffset]);

  useFrame(({ camera, pointer }, delta) => {
    if (
      !anchor.current ||
      !first.current ||
      !second.current ||
      !third.current ||
      !badge.current ||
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
      smooth.forEach((point, index) => point.copy(points[index]));
      initialized.current = true;
    }
    smooth.forEach((point, index) => {
      const distance = THREE.MathUtils.clamp(point.distanceTo(points[index]), 0.1, 1);
      point.lerp(points[index], Math.min(1, delta * (10 + distance * 40)));
    });
    curve.points[0].copy(third.current.translation());
    curve.points[1].copy(smooth[1]);
    curve.points[2].copy(smooth[0]);
    curve.points[3].copy(anchor.current.translation());
    const ribbonPoints = curve.getPoints(32);
    // Slight overlap keeps the strap visually connected to the upper ring.
    ribbonPoints[0].y -= 0.03;
    ribbonPoints[1].lerpVectors(ribbonPoints[0], ribbonPoints[3], 1 / 3);
    ribbonPoints[2].lerpVectors(ribbonPoints[0], ribbonPoints[3], 2 / 3);
    ribbonPoints.forEach((point) => {
      point.z += 0.4;
    });
    ribbon.current.geometry.setPoints(ribbonPoints);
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
  });

  curve.curveType = 'chordal';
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
          <RigidBody key={index} ref={ref} {...body} position={[(index + 1) * 0.5, 0, 0]}>
            <BallCollider args={[0.1]} />
          </RigidBody>
        ))}
        <RigidBody
          ref={badge}
          {...body}
          position={[2, 0, 0]}
          type={grabOffset ? 'kinematicPosition' : 'dynamic'}
        >
          <CuboidCollider args={[0.8, 1.125, 0.01]} />
          <group
            onPointerOver={() => setHovered(true)}
            onPointerOut={() => setHovered(false)}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={() => setGrabOffset(null)}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.target.setPointerCapture(event.pointerId);
              setGrabOffset(new THREE.Vector3().copy(event.point).sub(badge.current.translation()));
            }}
          >
            <primitive object={scene} scale={modelScale} position={modelOffset} />
          </group>
        </RigidBody>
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
