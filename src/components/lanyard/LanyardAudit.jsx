import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { createRibbonFromReference } from './ribbonGeometry.js';

const base = `${import.meta.env.BASE_URL}lanyard/models/`;
const anchors = [
  ['Strap_Join_Front', '#ff5668'],
  ['Strap_Join_Back', '#36bfff'],
  ['Card_Pivot', '#ffcf4a'],
  ['Hook_Root', '#78ef83'],
];

function Model({ variant, markers, deformation }) {
  const { scene } = useGLTF(`${base}Lanyard_${variant === 'Ribbon' ? 'Reference' : variant}.glb`);
  const data = useMemo(() => {
    const model = scene.clone(true);
    model.updateMatrixWorld(true);
    const points = anchors.map(([name, color]) => {
      const node = model.getObjectByName(name);
      if (!node) throw new Error(`Falta el nodo ${name}`);
      return {
        name,
        color,
        position: node.getWorldPosition(new THREE.Vector3()).toArray(),
        quaternion: node.getWorldQuaternion(new THREE.Quaternion()).toArray(),
      };
    });
    const ribbon = variant === 'Ribbon' ? createRibbonFromReference(model) : null;
    return { model, points, ribbon };
  }, [scene, variant]);
  useEffect(() => {
    data.ribbon?.update({
      bend: deformation === 'bend' || deformation === 'combined' ? 0.34 : 0,
      twist: deformation === 'twist' || deformation === 'combined' ? Math.PI / 4 : 0,
    });
  }, [data, deformation]);
  useEffect(() => () => data.ribbon?.dispose(), [data]);

  return (
    <>
      <primitive object={data.model} />
      {markers &&
        data.points.map(({ name, color, position, quaternion }) => (
          <group key={name} position={position} quaternion={quaternion}>
            <mesh>
              <sphereGeometry args={[0.009, 12, 8]} />
              <meshBasicMaterial color={color} depthTest={false} />
            </mesh>
            <axesHelper args={[0.07]} />
          </group>
        ))}
    </>
  );
}

export default function LanyardAudit() {
  const [variant, setVariant] = useState('Reference');
  const [markers, setMarkers] = useState(true);
  const [deformation, setDeformation] = useState('rest');
  return (
    <main className="audit">
      <h1>Inspección de credencial</h1>
      <p>
        Comparación estática de los GLB originales. Arrastrá para orbitar y usá la rueda para
        acercar.
      </p>
      <div className="audit-controls">
        <label>
          Modelo{' '}
          <select value={variant} onChange={(event) => setVariant(event.target.value)}>
            <option value="Reference">Referencia completa</option>
            <option value="Dynamic">Dinámico sin cinta principal</option>
            <option value="Ribbon">Cinta deformable de prueba</option>
          </select>
        </label>
        {variant === 'Ribbon' && (
          <label>
            Deformación{' '}
            <select value={deformation} onChange={(event) => setDeformation(event.target.value)}>
              <option value="rest">Reposo</option>
              <option value="bend">Flexión</option>
              <option value="twist">Torsión 45°</option>
              <option value="combined">Flexión y torsión</option>
            </select>
          </label>
        )}
        <label>
          <input
            type="checkbox"
            checked={markers}
            onChange={(event) => setMarkers(event.target.checked)}
          />{' '}
          Mostrar anclajes y ejes
        </label>
      </div>
      <p>
        Rojo: Front · azul: Back · amarillo: pivote de tarjeta · verde: gancho. Los ejes muestran la
        orientación local exportada; Front y Back están muy próximos.
      </p>
      <div className="audit-canvas">
        <Canvas
          camera={{ position: [0, 1.5, 3.8], fov: 35 }}
          dpr={[1, 1.5]}
          fallback={<p>WebGL no está disponible.</p>}
        >
          <color attach="background" args={['#35383c']} />
          <ambientLight intensity={1.4} />
          <directionalLight position={[2, 4, 5]} intensity={3} />
          <directionalLight position={[-3, 2, -4]} intensity={2} />
          <Suspense fallback={null}>
            <Model variant={variant} markers={markers} deformation={deformation} />
          </Suspense>
          <OrbitControls target={[0, 1.5, 0]} />
        </Canvas>
      </div>
    </main>
  );
}
