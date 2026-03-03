// ============ Scene Setup ============
const scene = new THREE.Scene();

// === Model forward correction (from Python math) ===
// Taxi OBJ faces +X, Three.js forward is -Z
const MODEL_FORWARD_OFFSET = -Math.PI / 2;

// 🔥 COORDINATE TRANSFORMATION (from working train code)
// track2.txt uses same format as Track.txt: x, y, z, nx, ny, nz
// Transform: (x, y, z) → (x * S, z * S, -y * S)
const SCALE = 0.01;
const PATH_LIFT = 0.015;

// Load 360 background
const txLoader = new THREE.TextureLoader();
txLoader.load('background.jpg', 
    (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = texture;
        updateStatus('bg', 'loaded');
    },
    undefined,
    (err) => {
        scene.background = new THREE.Color(0x000020);
        updateStatus('bg', 'loaded');
    }
);

scene.fog = new THREE.Fog(0x000020, 50, 500);

// ============ Renderer Setup ============
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMappingExposure = 1.2;
container.appendChild(renderer.domElement);

// ============ Stereo Cameras ============
const eyeSep = 0.064;
const asp = (container.clientWidth / 2) / container.clientHeight;
const camL = new THREE.PerspectiveCamera(60, asp, 0.1, 1000);
const camR = new THREE.PerspectiveCamera(60, asp, 0.1, 1000);

// ============ Lighting ============
scene.add(new THREE.AmbientLight(0xffffff, 1.5));

const sun = new THREE.DirectionalLight(0xffffff, 2.0);
sun.position.set(100, 200, 100);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -100;
sun.shadow.camera.right = sun.shadow.camera.top = 100;
scene.add(sun);

scene.add(new THREE.HemisphereLight(0x87ceeb, 0x8b7355, 1.0));

const fill1 = new THREE.DirectionalLight(0xffffff, 0.8);
fill1.position.set(-50, 50, 50);
scene.add(fill1);

const fill2 = new THREE.DirectionalLight(0xffffff, 0.8);
fill2.position.set(50, 50, -50);
scene.add(fill2);

// ============ Ground ============
const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ============ Spotlights (Car Headlights) ============
const spotL = new THREE.SpotLight(0xffffff, 5, 100, Math.PI / 6, 0.1, 2);
spotL.castShadow = true;
spotL.shadow.mapSize.set(1024, 1024);
scene.add(spotL);
scene.add(spotL.target);

const spotR = new THREE.SpotLight(0xffffff, 5, 100, Math.PI / 6, 0.1, 2);
spotR.castShadow = true;
spotR.shadow.mapSize.set(1024, 1024);
scene.add(spotR);
scene.add(spotR.target);

// ============ State Variables ============
let taxiRoot = null;
let taxi = null;
let mario = null;
let track = [];
let trackNormals = [];
let trackCurve = null;
let time = 0;
let taxiMat = null;
let xray = false;

// Adjustable parameters
let carHeightOffset = 0.05; // Changed to match TRAIN_LIFT
let carScale = 0.01;
let camDist = 7;

// Track projection state
let marioLoaded = false;
let trackDataLoaded = false;
let rawTrackData = null;

// ============ X-Ray Shader Material ============
const xrayMat = new THREE.ShaderMaterial({
    uniforms: { glowColor: { value: new THREE.Color(0x00ff88) } },
    vertexShader: `
        varying vec3 vN, vV;
        void main() {
            vN = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vV = -mv.xyz;
            gl_Position = projectionMatrix * mv;
        }
    `,
    fragmentShader: `
        uniform vec3 glowColor;
        varying vec3 vN, vV;
        void main() {
            float i = pow(0.6 - dot(normalize(vV), vN), 3.0);
            gl_FragColor = vec4(glowColor * i, 0.8);
        }
    `,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false
});

// ============ Helper Functions ============
function updateStatus(id, status) {
    const el = document.getElementById('s-' + id);
    if (el) {
        el.className = 'status-indicator status-' + status;
    }
}

// 🔥 Parse track with normals (like train code)
function parseTrack(txt) {
    const pts = [];
    const nrm = [];
    
    txt.split('\n').forEach(line => {
        const a = line.trim().split(/\s+/);
        if (a.length >= 6 && !line.startsWith('#')) {
            const [x, y, z, nx, ny, nz] = a.map(Number);
            if (!isNaN(x)) {
                pts.push({ x, y, z });
                nrm.push({ x: nx, y: ny, z: nz });
            }
        } else if (a.length >= 3 && !line.startsWith('#')) {
            // Fallback if no normals provided
            const [x, y, z] = a.map(Number);
            if (!isNaN(x)) {
                pts.push({ x, y, z });
                nrm.push({ x: 0, y: 1, z: 0 }); // Default up normal
            }
        }
    });
    
    console.log(`✅ Parsed ${pts.length} track points with normals`);
    return { points: pts, normals: nrm };
}

// 🔥 Transform coordinates exactly like train code
function transformTrackPoints(rawData) {
    console.log(`🎯 Transforming ${rawData.points.length} track points...`);
    
    const transformedPoints = [];
    const transformedNormals = [];
    
    rawData.points.forEach((p, i) => {
        // 🔥 EXACT transformation from train code:
        // (x, y, z) → (x * S, z * S, -y * S)
        const transformed = new THREE.Vector3(
            p.x * SCALE,
            p.z * SCALE,
            -p.y * SCALE
        );
        
        // Apply normal offset (PATH_LIFT)
        const n = rawData.normals[i];
        const transformedNormal = new THREE.Vector3(
            n.x,
            n.z,
            -n.y
        ).normalize();
        
        transformed.addScaledVector(transformedNormal, PATH_LIFT);
        
        transformedPoints.push(transformed);
        transformedNormals.push(transformedNormal);
    });
    
    console.log(`✅ Transformation complete: ${transformedPoints.length} points`);
    
    // Log bounds for debugging
    const xs = transformedPoints.map(p => p.x);
    const ys = transformedPoints.map(p => p.y);
    const zs = transformedPoints.map(p => p.z);
    console.log(`📊 Transformed track bounds:`);
    console.log(`   X: ${Math.min(...xs).toFixed(3)} to ${Math.max(...xs).toFixed(3)}`);
    console.log(`   Y: ${Math.min(...ys).toFixed(3)} to ${Math.max(...ys).toFixed(3)}`);
    console.log(`   Z: ${Math.min(...zs).toFixed(3)} to ${Math.max(...zs).toFixed(3)}`);
    
    return { points: transformedPoints, normals: transformedNormals };
}

// 🔥 Get interpolated normal (from train code)
function getNormal(t) {
    const total = trackNormals.length;
    const scaledT = t * (total - 1);
    const i = Math.floor(scaledT);
    const alpha = scaledT - i;
    
    const n1 = trackNormals[i % total];
    const n2 = trackNormals[(i + 1) % total];
    
    return new THREE.Vector3().lerpVectors(n1, n2, alpha).normalize();
}

// 🔥 Build track visualization
function tryBuildTrack() {
    if (!marioLoaded || !trackDataLoaded) {
        console.log(`⏳ Waiting... Mario: ${marioLoaded}, Track: ${trackDataLoaded}`);
        return;
    }

    console.log('🚀 Building track...');
    
    // Remove old track elements
    scene.children = scene.children.filter(child => {
        const isTrackElement = 
            (child instanceof THREE.Mesh && child.geometry instanceof THREE.TubeGeometry) ||
            (child instanceof THREE.Line && child.material?.color?.getHex() === 0xffff00) ||
            (child instanceof THREE.Mesh && child.geometry instanceof THREE.SphereGeometry);
        
        if (isTrackElement) {
            child.geometry?.dispose();
            child.material?.dispose();
            return false;
        }
        return true;
    });

    // Transform track points using train code method
    const transformed = transformTrackPoints(rawTrackData);
    track = transformed.points;
    trackNormals = transformed.normals;
    
    if (track.length < 3) {
        console.error('❌ Not enough track points');
        return;
    }

    trackCurve = new THREE.CatmullRomCurve3(track, true, 'catmullrom', 0.5);

    // Create track tube
    const tubeGeometry = new THREE.TubeGeometry(
        trackCurve, 
        track.length * 3,
        0.04,
        12,
        true
    );
    
    const tube = new THREE.Mesh(
        tubeGeometry,
        new THREE.MeshStandardMaterial({
            color: 0xff3333,
            roughness: 0.7,
            metalness: 0.3,
            emissive: 0x880000,
            emissiveIntensity: 0.6
        })
    );

    tube.castShadow = true;
    tube.receiveShadow = true;
    scene.add(tube);
    console.log('✅ Red track tube created');
    
    // Yellow centerline
    const linePoints = trackCurve.getPoints(track.length * 4);
    const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(linePoints),
        new THREE.LineBasicMaterial({ 
            color: 0xffff00, 
            linewidth: 3
        })
    );
    scene.add(line);
    console.log('✅ Yellow centerline added');

    // Debug markers every 50 points
    track.forEach((p, idx) => {
        if (idx % 50 === 0) {
            const marker = new THREE.Mesh(
                new THREE.SphereGeometry(0.1),
                new THREE.MeshBasicMaterial({ color: 0xff0000 })
            );
            marker.position.copy(p);
            scene.add(marker);
        }
    });
    console.log('🔴 Track markers placed');
}

// ============ Load Mario Kart Map ============
new THREE.GLTFLoader().load('MarioKart8.glb', 
    gltf => {
        mario = gltf.scene;

        mario.traverse(child => {
            if (child.isMesh) {
                if (child.material) {
                    child.material.emissive = new THREE.Color(0x111111);
                    child.material.emissiveIntensity = 0.3;
                }
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });

        // 🔥 Same scaling as train code
        mario.scale.set(0.01, 0.01, 0.01);
        mario.position.set(0, 0, 0);

        scene.add(mario);
        
        console.log('✅ Mario Kart map loaded');
        updateStatus('mario', 'loaded');
        
        marioLoaded = true;
        tryBuildTrack();
    },
    undefined,
    error => {
        console.error('❌ Mario Kart load failed:', error);
        updateStatus('mario', 'error');
        marioLoaded = true;
        tryBuildTrack();
    }
);

// ============ Load Track Data ============
fetch('track2.txt')
    .then(r => r.text())
    .then(txt => {
        rawTrackData = parseTrack(txt);
        
        console.log('✅ Track data loaded');
        console.log(`📊 Raw track: ${rawTrackData.points.length} points, ${rawTrackData.normals.length} normals`);
        updateStatus('track', 'loaded');
        
        trackDataLoaded = true;
        tryBuildTrack();
    })
    .catch(err => {
        console.log('❌ Track load failed, using fallback');
        const pts = [], nrm = [];
        for (let i = 0; i < 100; i++) {
            const a = (i / 100) * Math.PI * 2;
            pts.push({
                x: Math.cos(a) * 100,
                y: 0,
                z: Math.sin(a) * 100
            });
            nrm.push({ x: 0, y: 1, z: 0 });
        }
        rawTrackData = { points: pts, normals: nrm };
        updateStatus('track', 'loaded');
        trackDataLoaded = true;
        tryBuildTrack();
    });

// ============ Load Taxi Car ============
const mtlLoader = new THREE.MTLLoader();
mtlLoader.load('TaxiCar.mtl', 
    materials => {
        materials.preload();
        const objLoader = new THREE.OBJLoader();
        objLoader.setMaterials(materials);
        objLoader.load('TaxiCar.obj', obj => {
            taxiRoot = new THREE.Object3D();
            scene.add(taxiRoot);

            taxi = obj;
            taxi.scale.setScalar(carScale);

            taxi.traverse(child => {
                if (child.isMesh) {
                    child.material.emissive = new THREE.Color(0x222222);
                    child.material.emissiveIntensity = 0.5;
                    taxiMat = child.material;
                    child.castShadow = child.receiveShadow = true;
                }
            });

            taxi.position.set(0, 0.35, 0);
            taxi.rotation.x = -Math.PI / 2;
            taxiRoot.add(taxi);

            console.log('✅ Taxi loaded');
            updateStatus('taxi', 'loaded');
        });
    }, 
    undefined, 
    () => {
        new THREE.OBJLoader().load('TaxiCar.obj', obj => {
            taxiRoot = new THREE.Object3D();
            scene.add(taxiRoot);

            taxi = obj;
            taxi.scale.setScalar(carScale);

            taxi.traverse(child => {
                if (child.isMesh) {
                    child.material = new THREE.MeshStandardMaterial({ 
                        color: 0xffcc00, 
                        emissive: 0x333300, 
                        emissiveIntensity: 0.3 
                    });
                    taxiMat = child.material;
                    child.castShadow = child.receiveShadow = true;
                }
            });

            taxi.position.set(0, 0.35, 0);
            taxi.rotation.x = -Math.PI / 2;
            taxiRoot.add(taxi);

            console.log('✅ Taxi loaded (no MTL)');
            updateStatus('taxi', 'loaded');
        }, undefined, () => {
            taxiRoot = new THREE.Object3D();
            scene.add(taxiRoot);

            const geometry = new THREE.BoxGeometry(0.4, 0.2, 0.6);
            const material = new THREE.MeshStandardMaterial({ 
                color: 0xffcc00, 
                emissive: 0x333333 
            });
            taxi = new THREE.Mesh(geometry, material);
            taxi.castShadow = true;
            taxiMat = material;
            taxi.position.set(0, 0.1, 0);
            taxiRoot.add(taxi);

            console.log('✅ Taxi fallback box created');
            updateStatus('taxi', 'loaded');
        });
    }
);

// ============ GUI Controls ============
document.getElementById('c-fov').oninput = e => {
    const v = +e.target.value;
    camL.fov = camR.fov = v;
    camL.updateProjectionMatrix();
    camR.updateProjectionMatrix();
    document.getElementById('v-fov').textContent = v + '°';
};

document.getElementById('c-height').oninput = e => {
    carHeightOffset = +e.target.value;
    document.getElementById('v-height').textContent = carHeightOffset.toFixed(2);
};

document.getElementById('c-scale').oninput = e => {
    carScale = +e.target.value;
    document.getElementById('v-scale').textContent = carScale.toFixed(3);
    if (taxi) {
        taxi.scale.setScalar(carScale);
    }
};

document.getElementById('c-cam').oninput = e => {
    camDist = +e.target.value;
    document.getElementById('v-cam').textContent = camDist.toFixed(1);
};

document.getElementById('c-left').oninput = e => {
    spotL.intensity = +e.target.value;
    document.getElementById('v-left').textContent = (+e.target.value).toFixed(1);
};

document.getElementById('c-right').oninput = e => {
    spotR.intensity = +e.target.value;
    document.getElementById('v-right').textContent = (+e.target.value).toFixed(1);
};

document.getElementById('c-color').oninput = e => {
    const color = new THREE.Color(e.target.value);
    spotL.color.copy(color);
    spotR.color.copy(color);
};

document.getElementById('c-angle').oninput = e => {
    const v = +e.target.value;
    spotL.angle = spotR.angle = v;
    document.getElementById('v-angle').textContent = (v * 180 / Math.PI).toFixed(0) + '°';
};

document.getElementById('c-pen').oninput = e => {
    const v = +e.target.value;
    spotL.penumbra = spotR.penumbra = v;
    document.getElementById('v-pen').textContent = v.toFixed(2);
};

document.getElementById('c-dec').oninput = e => {
    const v = +e.target.value;
    spotL.decay = spotR.decay = v;
    document.getElementById('v-dec').textContent = v.toFixed(1);
};

document.getElementById('xray-toggle').onclick = () => {
    xray = !xray;
    const button = document.getElementById('xray-toggle');
    if (xray) {
        button.className = 'xray';
        button.textContent = '✨ X-Ray Active';
        taxi?.traverse(child => { 
            if (child.isMesh) child.material = xrayMat; 
        });
    } else {
        button.className = 'normal';
        button.textContent = '🚗 Normal Mode';
        taxi?.traverse(child => { 
            if (child.isMesh) child.material = taxiMat; 
        });
    }
};

// ============ Animation Loop ============
function animate() {
    requestAnimationFrame(animate);
    time += 0.0008;

    if (taxiRoot && trackCurve && track.length > 0) {
        const t = time % 1;

        // === Get position and tangent from curve ===
        const p = trackCurve.getPointAt(t);
        const tangent = trackCurve.getTangentAt(t).normalize();
        
        // === Get interpolated normal ===
        const normal = getNormal(t);
        
        // === Build coordinate frame ===
        const right = new THREE.Vector3().crossVectors(normal, tangent).normalize();
        const up = new THREE.Vector3().crossVectors(tangent, right).normalize();
        
        // === Position with height offset ===
        const pos = p.clone().addScaledVector(up, carHeightOffset);
        taxiRoot.position.copy(pos);

        // === Orientation using tangent direction ===
        const yaw = Math.atan2(tangent.x, tangent.z) + MODEL_FORWARD_OFFSET;
        const pitch = Math.asin(tangent.y);

        taxiRoot.rotation.set(
            -pitch,  // X: uphill / downhill
            yaw,     // Y: turning left / right
            0        // Z: roll
        );

        // === Headlights positioning ===
        const worldPos = taxiRoot.position;
        const forward = tangent.clone();

        const carUp = new THREE.Vector3(0, 0.15, 0)
            .applyEuler(taxiRoot.rotation);

        const carRight = new THREE.Vector3(0.15, 0, 0)
            .applyEuler(taxiRoot.rotation);

        spotL.position.copy(worldPos).add(carUp).sub(carRight);
        spotR.position.copy(worldPos).add(carUp).add(carRight);

        spotL.target.position.copy(spotL.position)
            .add(forward.clone().multiplyScalar(10));
        spotR.target.position.copy(spotR.position)
            .add(forward.clone().multiplyScalar(10));

        // === Stereo chase camera ===
        const upVec = new THREE.Vector3(0, 1, 0);

        const cameraPosition = worldPos.clone()
            .sub(forward.clone().multiplyScalar(camDist))
            .add(upVec.clone().multiplyScalar(3));

        const cameraTarget = worldPos.clone()
            .add(forward.clone().multiplyScalar(1))
            .add(upVec.clone().multiplyScalar(0.3));

        const cameraDir = new THREE.Vector3()
            .subVectors(cameraTarget, cameraPosition)
            .normalize();

        const cameraRight = new THREE.Vector3()
            .crossVectors(cameraDir, upVec)
            .normalize();

        camL.position.copy(cameraPosition)
            .add(cameraRight.clone().multiplyScalar(-eyeSep / 2));
        camR.position.copy(cameraPosition)
            .add(cameraRight.clone().multiplyScalar(eyeSep / 2));

        camL.lookAt(cameraTarget);
        camR.lookAt(cameraTarget);
    }

    // Optional map rotation
    if (mario) mario.rotation.y += 0.003;

    const w = container.clientWidth;
    const h = container.clientHeight;

    renderer.setScissorTest(true);

    renderer.setViewport(0, 0, w / 2, h);
    renderer.setScissor(0, 0, w / 2, h);
    renderer.render(scene, camL);

    renderer.setViewport(w / 2, 0, w / 2, h);
    renderer.setScissor(w / 2, 0, w / 2, h);
    renderer.render(scene, camR);

    renderer.setScissorTest(false);
}

animate();

// ============ Window Resize ============
window.onresize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h);
    const aspect = (w / 2) / h;
    camL.aspect = camR.aspect = aspect;
    camL.updateProjectionMatrix();
    camR.updateProjectionMatrix();
};