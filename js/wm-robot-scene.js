// Shared, locally hosted 3D Franka Panda studio for Act 01: dynamic conveyor picking of a tennis ball.
// One WebGL renderer serves every card. Each card owns a 2D canvas and asks the studio to render its
// own scene state, which comes from WMKin.sim(mode, t) in js/wm-kinematics.js. three.js and the
// quantized Panda meshes load on demand when the first card nears the screen. If WebGL, the meshes or
// gzip decompression are unavailable, mount() reports failure and the figure keeps its SVG fallback.
(function () {
  'use strict';
  let T = window.THREE;
  const SCRIPT = document.currentScript.src;
  const ASSETS = new URL('../assets/robot/', SCRIPT);
  const THREE_URL = new URL('vendor/three.min.js', SCRIPT);
  const KIN = window.WMKin;
  const clients = new Set();
  let studio, studioLoad;

  const canWebGL = (() => {
    if (!KIN || typeof DecompressionStream !== 'function') return false;
    if (T) return true;
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch { return false; }
  })();

  function loadThree() {
    if (T) return Promise.resolve(T);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = THREE_URL.href;
      s.async = true;
      // The classic build announces its own deprecation on load. Keep that one notice out of the console.
      const warn = console.warn;
      console.warn = (...args) => { if (!/build\/three(\.min)?\.js/.test(String(args[0]))) warn.apply(console, args); };
      const done = () => { console.warn = warn; };
      s.onload = () => { done(); T = window.THREE; T ? resolve(T) : reject(Error('THREE missing')); };
      s.onerror = () => { done(); reject(Error('three.min.js could not load')); };
      document.head.appendChild(s);
    });
  }

  const clamp01 = u => Math.max(0, Math.min(1, u));

  function createStudio() {
    const K = KIN.K;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.setSize(960, 600, false);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.AgXToneMapping || T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const world = new T.Scene();
    const camera = new T.PerspectiveCamera(27.8, 16 / 10, 0.05, 20);

    // ---------- Product-photography environment: softboxes and black flags ----------
    const env = new T.Scene();
    env.background = new T.Color('#222226');
    const envCard = (x, y, z, w, h, color) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    envCard(0.0, 5.2, 0.4, 7.6, 2.6, new T.Color(6.6, 6.6, 6.6));
    envCard(-3.8, 3.0, 2.8, 4.6, 4.6, new T.Color(3.3, 3.35, 3.45));
    envCard(3.6, 1.8, -2.4, 3.6, 3.6, new T.Color(1.4, 1.48, 1.58));
    envCard(-2.8, 0.6, -2.6, 3.4, 3.6, new T.Color(0, 0, 0));
    envCard(2.6, 0.4, 2.8, 3.0, 3.0, new T.Color(0, 0, 0));
    const pmrem = new T.PMREMGenerator(renderer);
    world.environment = pmrem.fromScene(env, 0.04).texture;
    pmrem.dispose();
    env.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });

    // ---------- Lighting: key, soft hemisphere and a crisp rim ----------
    world.add(new T.HemisphereLight('#f8f8fa', '#46464a', 0.42));
    const key = new T.DirectionalLight('#fffcf7', 2.3);
    key.position.set(-0.6, 2.4, 1.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -0.72, right: 0.72, top: 0.72, bottom: -0.72, near: 0.5, far: 4.5 });
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.0008;
    key.target.position.set(0.32, 0.12, -0.04);
    world.add(key, key.target);
    const rim = new T.DirectionalLight('#ffffff', 1.2);
    rim.position.set(-0.35, 1.05, -1.85);
    rim.target.position.set(0.28, 0.24, 0.0);
    world.add(rim, rim.target);

    // ---------- Materials ----------
    const materials = {
      white: new T.MeshPhysicalMaterial({ color: '#f4f4f5', metalness: 0.03, roughness: 0.30, clearcoat: 0.42, clearcoatRoughness: 0.22 }),
      off_white: new T.MeshStandardMaterial({ color: '#cdd1d6', metalness: 0.46, roughness: 0.28 }),
      black: new T.MeshStandardMaterial({ color: '#1d1d1f', metalness: 0.16, roughness: 0.44, envMapIntensity: 0.9 }),
      light_blue: new T.MeshStandardMaterial({ color: '#0071e3', metalness: 0.24, roughness: 0.24 }),
      green: new T.MeshStandardMaterial({ color: '#7db8f5', emissive: '#0071e3', emissiveIntensity: 0.28 }),
    };
    const aluminium = new T.MeshStandardMaterial({ color: '#c8cdd2', metalness: 0.62, roughness: 0.26 });
    const brushed = new T.MeshStandardMaterial({ color: '#b4b9bf', metalness: 0.78, roughness: 0.36 });
    const groove = new T.MeshStandardMaterial({ color: '#6c7076', metalness: 0.6, roughness: 0.34 });
    const endCap = new T.MeshStandardMaterial({ color: '#2c2c2e', metalness: 0.25, roughness: 0.45, envMapIntensity: 0.9 });
    const beltSurface = new T.MeshStandardMaterial({ color: '#1d4a3e', metalness: 0.0, roughness: 0.86, envMapIntensity: 0.6 });
    const slatMat = new T.MeshStandardMaterial({ color: '#2a6152', metalness: 0.02, roughness: 0.72, envMapIntensity: 0.65 });

    const mesh = (geo, mat, parent = world, shadow = true) => {
      const m = new T.Mesh(geo, mat);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      parent.add(m);
      return m;
    };
    const flat = (geo, mat, parent = world) => {
      const m = new T.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      parent.add(m);
      return m;
    };

    // Shadow-catching studio floor
    const floor = flat(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ color: '#1d1d1f', opacity: 0.105 }));
    floor.receiveShadow = true;

    // Radial textures: contact shadows and the blue forecast glow.
    const radialTex = stops => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      stops.forEach(([o, col]) => r.addColorStop(o, col));
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    };
    const contactTex = radialTex([[0, 'rgba(18,20,24,0.24)'], [0.45, 'rgba(18,20,24,0.10)'], [1, 'rgba(18,20,24,0)']]);
    const ballShadowTex = radialTex([[0, 'rgba(18,20,24,0.34)'], [0.45, 'rgba(18,20,24,0.13)'], [1, 'rgba(18,20,24,0)']]);
    const glowTex = radialTex([[0, 'rgba(0,113,227,0.55)'], [0.4, 'rgba(0,113,227,0.2)'], [1, 'rgba(0,113,227,0)']]);
    const contact = (w, h, x, z, opacity = 1, parent = world) => {
      const m = flat(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: contactTex, transparent: true, opacity, depthWrite: false }), parent);
      m.position.set(x, 0.0003, z);
      return m;
    };

    // Robot pedestal ring
    const base = mesh(new T.CylinderGeometry(0.114, 0.119, 0.011, 72), materials.off_white);
    base.position.y = 0.0055;
    contact(0.33, 0.33, 0, 0);

    // ---------- Conveyor: emerald-slate belt, aluminium rails, rotating brushed rollers ----------
    const beltGroup = new T.Group();
    beltGroup.position.set(K.BELT_X, 0, 0);
    world.add(beltGroup);
    const Z0 = K.Z_END, Z1 = K.Z_ENTRY, LEN = Z1 - Z0, ZM = (Z0 + Z1) / 2, RR = K.ROLLER_R, TOP = K.BELT_TOP;
    mesh(new T.BoxGeometry(0.126, TOP - 0.004, LEN), beltSurface, beltGroup).position.set(0, (TOP + 0.004) / 2, ZM);
    [-0.071, 0.071].forEach(rx => {
      mesh(new T.BoxGeometry(0.014, TOP + 0.003, LEN + 0.022), aluminium, beltGroup).position.set(rx, (TOP + 0.003) / 2, ZM);
      [Z0 - 0.012, Z1 + 0.012].forEach(cz => {
        mesh(new T.BoxGeometry(0.0145, TOP + 0.0035, 0.006), endCap, beltGroup).position.set(rx, (TOP + 0.003) / 2, cz);
      });
      // Hairline calibration ticks every 10 cm on the rail tops
      for (let tz = -0.2; tz <= 0.31; tz += 0.1) {
        const tick = mesh(new T.BoxGeometry(0.011, 0.0008, 0.0018), groove, beltGroup, false);
        tick.position.set(rx, TOP + 0.0036, tz);
      }
    });
    const rollers = [Z0, Z1].map(rz => {
      const grp = new T.Group();
      grp.position.set(0, TOP - RR, rz);
      mesh(new T.CylinderGeometry(RR, RR, 0.130, 40), brushed, grp).rotation.z = Math.PI / 2;
      for (let g = 0; g < 4; g++) {
        const ang = (g / 4) * Math.PI * 2;
        const bar = mesh(new T.BoxGeometry(0.128, 0.0022, 0.003), groove, grp, false);
        bar.position.set(0, Math.cos(ang) * (RR - 0.0004), Math.sin(ang) * (RR - 0.0004));
        bar.rotation.x = ang;
      }
      // Machined end hubs
      [-0.0665, 0.0665].forEach(hx => {
        mesh(new T.CylinderGeometry(0.009, 0.009, 0.004, 24), aluminium, grp, false).rotation.z = Math.PI / 2;
        grp.children[grp.children.length - 1].position.x = hx;
      });
      beltGroup.add(grp);
      return grp;
    });
    const SLATS = 18, PITCH = LEN / SLATS;
    const slats = Array.from({ length: SLATS }, () => {
      const s = mesh(new T.BoxGeometry(0.118, 0.0014, 0.005), slatMat, beltGroup, false);
      s.position.y = TOP + 0.0005;
      s.receiveShadow = true;
      return s;
    });
    contact(0.22, LEN + 0.08, 0, ZM, 0.75, beltGroup);

    // ---------- Landing pad beside the belt ----------
    const pad = mesh(new T.CylinderGeometry(0.060, 0.063, K.PAD_TOP, 72), aluminium);
    pad.position.set(K.PAD_X, K.PAD_TOP / 2, K.PAD_Z);
    const padInset = mesh(new T.CylinderGeometry(0.047, 0.047, 0.0012, 64), new T.MeshStandardMaterial({ color: '#f5f5f7', roughness: 0.5, metalness: 0.08 }), world, false);
    padInset.position.set(K.PAD_X, K.PAD_TOP + 0.0004, K.PAD_Z);
    padInset.receiveShadow = true;
    const padRing = mesh(new T.TorusGeometry(0.034, 0.0009, 8, 96), new T.MeshStandardMaterial({ color: '#0071e3', roughness: 0.4, metalness: 0.1 }), world, false);
    padRing.rotation.x = Math.PI / 2;
    padRing.position.set(K.PAD_X, K.PAD_TOP + 0.0012, K.PAD_Z);
    contact(0.19, 0.19, K.PAD_X, K.PAD_Z, 0.85);

    // ---------- Tennis ball: felt yellow with the white seam ----------
    const ballTex = (() => {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 512;
      const g = c.getContext('2d');
      g.fillStyle = '#c4dc12';
      g.fillRect(0, 0, 1024, 512);
      // Felt grain
      for (let i = 0; i < 9000; i++) {
        const v = Math.random();
        g.fillStyle = v > 0.5 ? `rgba(255,255,210,${(0.05 * v).toFixed(3)})` : `rgba(70,90,0,${(0.07 * (1 - v)).toFixed(3)})`;
        g.fillRect(Math.random() * 1024, Math.random() * 512, 1.6, 1.6);
      }
      // Seam: x = a cos t + b cos 3t, y = a sin t - b sin 3t, z = c sin 2t on the unit sphere.
      const pts = [];
      for (let i = 0; i <= 720; i++) {
        const t = (i / 720) * Math.PI * 2;
        const x = 0.75 * Math.cos(t) + 0.25 * Math.cos(3 * t), y = 0.75 * Math.sin(t) - 0.25 * Math.sin(3 * t), z = 0.8660254 * Math.sin(2 * t);
        pts.push([(Math.atan2(y, x) / (2 * Math.PI) + 0.5) * 1024, (0.5 - Math.asin(Math.max(-1, Math.min(1, z))) / Math.PI) * 512]);
      }
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [width, style] of [[19, 'rgba(120,140,10,0.35)'], [13, '#f7f8ef']]) {
        g.strokeStyle = style; g.lineWidth = width;
        for (const shift of [-1024, 0, 1024]) {
          g.beginPath();
          let pen = false;
          for (let i = 0; i < pts.length; i++) {
            const [u, v] = pts[i];
            if (i && Math.abs(u - pts[i - 1][0]) > 512) pen = false;
            if (pen) g.lineTo(u + shift, v); else g.moveTo(u + shift, v);
            pen = true;
          }
          g.stroke();
        }
      }
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    })();
    const ballMat = new T.MeshPhysicalMaterial({ map: ballTex, roughness: 0.92, metalness: 0, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new T.Color('#eaff7a'), envMapIntensity: 0.6 });
    const ball = mesh(new T.SphereGeometry(K.BALL_R, 48, 32), ballMat);
    const ballSpin = new T.Quaternion(), ballTilt = new T.Quaternion().setFromEuler(new T.Euler(0.5, 0.9, 0.2));
    const axisX = new T.Vector3(1, 0, 0);
    const ballShadow = flat(new T.PlaneGeometry(0.094, 0.094), new T.MeshBasicMaterial({ map: ballShadowTex, transparent: true, opacity: 0.22, depthWrite: false }));

    // ---------- Stale observation ghost (baselines) ----------
    const ghostMat = new T.MeshStandardMaterial({ color: '#8e8e93', roughness: 0.6, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false });
    const ghost = new T.Mesh(new T.SphereGeometry(K.BALL_R, 40, 24), ghostMat);
    world.add(ghost);
    const ghostRingMat = new T.MeshBasicMaterial({ color: '#6e6e73', transparent: true, opacity: 0.5, depthWrite: false });
    const ghostRing = flat(new T.RingGeometry(K.BALL_R + 0.004, K.BALL_R + 0.0058, 64), ghostRingMat);

    // ---------- Forecast hologram (WM4VLA): wire globe, soft fill, glow, trajectory arc ----------
    const holoTex = (() => {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 512;
      const g = c.getContext('2d');
      g.clearRect(0, 0, 1024, 512);
      g.strokeStyle = 'rgba(0,113,227,1)';
      g.shadowColor = 'rgba(60,160,255,0.9)';
      g.shadowBlur = 6;
      g.lineWidth = 9;
      for (let i = 0; i < 10; i++) { const x = (i + 0.5) * 1024 / 10; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
      g.lineWidth = 7;
      for (let j = 1; j < 5; j++) { const y = j * 512 / 5; g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    })();
    const holo = new T.Group();
    world.add(holo);
    const holoWireMat = new T.MeshBasicMaterial({ map: holoTex, transparent: true, opacity: 0.95, side: T.DoubleSide, depthWrite: false, toneMapped: false });
    const holoWire = new T.Mesh(new T.SphereGeometry(K.BALL_R * 1.02, 48, 32), holoWireMat);
    holoWire.rotation.z = 0.32;
    const holoFillMat = new T.MeshBasicMaterial({ color: '#0071e3', transparent: true, opacity: 0.13, depthWrite: false, toneMapped: false });
    const holoFill = new T.Mesh(new T.SphereGeometry(K.BALL_R * 0.98, 40, 24), holoFillMat);
    const holoGlowMat = new T.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
    const holoGlow = new T.Sprite(holoGlowMat);
    holoGlow.scale.setScalar(K.BALL_R * 3.6);
    holo.add(holoGlow, holoFill, holoWire);
    const holoPoolMat = new T.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
    const holoPool = flat(new T.PlaneGeometry(0.12, 0.12), holoPoolMat);

    // Camera-facing ribbon from the ball to its forecast, rewritten in place every frame.
    const ARC_N = 28;
    const arcGeo = new T.BufferGeometry();
    const arcPos = new Float32Array((ARC_N + 1) * 2 * 3);
    arcGeo.setAttribute('position', new T.BufferAttribute(arcPos, 3));
    const arcIdx = [];
    for (let i = 0; i < ARC_N; i++) { const a = i * 2; arcIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    arcGeo.setIndex(arcIdx);
    const arcMat = new T.MeshBasicMaterial({ color: '#0071e3', transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, toneMapped: false });
    const arc = new T.Mesh(arcGeo, arcMat);
    arc.frustumCulled = false;
    world.add(arc);
    const beadMat = new T.MeshBasicMaterial({ color: '#4da3ff', transparent: true, opacity: 1, depthWrite: false, toneMapped: false });
    const bead = new T.Mesh(new T.SphereGeometry(0.0042, 16, 12), beadMat);
    world.add(bead);
    const pulseMat = new T.MeshBasicMaterial({ color: '#0071e3', transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, toneMapped: false });
    const pulse = flat(new T.RingGeometry(0.92, 1, 72), pulseMat);
    const vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3(), vT = new T.Vector3(), vS = new T.Vector3(), vP = new T.Vector3();
    function arcPoint(out, a, b, apex, u) {
      out.lerpVectors(a, b, u);
      out.y += apex * 4 * u * (1 - u);
      return out;
    }

    // ---------- Panda hierarchy ----------
    const robot = new T.Group();
    robot.rotation.x = -Math.PI / 2;
    world.add(robot);
    const joints = [], fingers = [];
    let ready = false, failed = false;

    const fetchAsset = async name => {
      const res = await fetch(new URL(name, ASSETS));
      if (!res.ok) throw Error(`Robot asset ${name}: ${res.status}`);
      if (name.endsWith('.json')) return res.json();
      return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    };

    const load = Promise.all([fetchAsset('panda-q.json'), fetchAsset('panda-q.gz')])
      .then(([model, buffer]) => {
        if (failed) return;
        const geometries = {};
        for (const [name, entry] of Object.entries(model.meshes)) {
          const geometry = new T.BufferGeometry();
          const q = new Uint16Array(buffer, ...entry.position);
          const position = new Float32Array(q.length);
          const [ox, oy, oz] = entry.offset, [sx, sy, sz] = entry.scale;
          for (let i = 0; i < q.length; i += 3) {
            position[i] = q[i] * sx + ox;
            position[i + 1] = q[i + 1] * sy + oy;
            position[i + 2] = q[i + 2] * sz + oz;
          }
          geometry.setAttribute('position', new T.BufferAttribute(position, 3));
          geometry.setAttribute('normal', new T.BufferAttribute(new Int8Array(buffer, ...entry.normal), 3, true));
          geometry.setIndex(new T.BufferAttribute(new (entry.index32 ? Uint32Array : Uint16Array)(buffer, ...entry.index), 1));
          geometry.computeBoundingSphere();
          geometries[name] = geometry;
        }
        (function build(node, parent) {
          const origin = new T.Group();
          origin.position.fromArray(node.pos);
          const [w, x, y, z] = node.quat;
          origin.quaternion.set(x, y, z, w).normalize();
          parent.add(origin);
          const body = new T.Group();
          origin.add(body);
          if (node.joint) (node.joint.name.startsWith('finger') ? fingers : joints).push(body);
          for (const piece of node.meshes) mesh(geometries[piece.name], materials[piece.material] || materials.white, body);
          node.children.forEach(child => build(child, body));
        })(model.body, robot);
        ready = true;
        clients.forEach(c => c.refresh());
      })
      .catch(error => {
        failed = true;
        console.warn('Robot model could not load, the SVG fallback stays active.', error);
        clients.forEach(c => c.fail());
      });

    function render(state, width, height) {
      if (!ready) return false;
      const s = state;
      for (let i = 0; i < joints.length; i++) joints[i].rotation.z = s.q[i];
      for (let i = 0; i < fingers.length; i++) fingers[i].position.y = s.finger;

      // The shared clock drives the belt cleats and both rollers, even while a controller stalls.
      const travel = s.t * K.V;
      const shift = ((travel % PITCH) + PITCH) % PITCH;
      for (let i = 0; i < SLATS; i++) {
        let z = Z0 + i * PITCH - shift;
        if (z < Z0) z += LEN;
        slats[i].position.z = z;
        const taper = KIN.smooth(Math.min(z - Z0, Z1 - z) / 0.028);
        slats[i].scale.z = Math.max(0.001, taper);
        slats[i].visible = taper > 0.01;
      }
      rollers[0].rotation.x = rollers[1].rotation.x = -travel / RR;

      // Ball
      const b = s.ball;
      ball.visible = b.opacity > 0.01;
      ballMat.transparent = b.opacity < 0.995;
      ballMat.opacity = b.opacity;
      ball.position.set(b.x, b.y, b.z);
      ballSpin.setFromAxisAngle(axisX, b.spin);
      ball.quaternion.copy(ballSpin).multiply(ballTilt);
      const lift = Math.max(0, b.y - K.BALL_R - b.surface);
      const fade = clamp01(1 - lift / 0.10) * b.opacity;
      ballShadow.visible = fade > 0.02;
      ballShadow.position.set(b.x, b.surface + 0.0016, b.z);
      ballShadow.scale.setScalar(1 + lift * 3.2);
      ballShadow.material.opacity = 0.26 * fade;

      // Stale observation ghost
      const g = s.ghost;
      ghost.visible = ghostRing.visible = !!g && g.opacity > 0.01;
      if (ghost.visible) {
        ghost.position.set(K.BELT_X, K.BALL_Y, g.z);
        ghostRing.position.set(K.BELT_X, K.BELT_TOP + 0.0022, g.z);
        ghostMat.opacity = 0.46 * g.opacity;
        ghostRingMat.opacity = 0.7 * g.opacity;
      }

      // Forecast hologram and the arc that reaches it
      const h = s.holo;
      const show = !!h && h.opacity > 0.01;
      holo.visible = holoPool.visible = show;
      arc.visible = bead.visible = show && h.lead > 0.012;
      if (show) {
        const breathe = 0.5 + 0.5 * Math.sin(s.t * 2.6);
        holo.position.set(K.BELT_X, K.BALL_Y, h.z);
        holoWire.rotation.y = s.t * 0.5;
        holoWireMat.opacity = (0.78 + 0.2 * breathe) * h.opacity;
        holoFillMat.opacity = (0.07 + 0.04 * breathe + 0.12 * h.merge) * h.opacity;
        holoGlowMat.opacity = (0.26 + 0.16 * breathe) * h.opacity;
        holo.scale.setScalar(1 + 0.05 * h.merge);
        holoPool.position.set(K.BELT_X, K.BELT_TOP + 0.002, h.z);
        holoPoolMat.opacity = (0.55 + 0.25 * breathe) * h.opacity;
        if (arc.visible) {
          const R = K.BALL_R;
          vA.set(K.BELT_X, K.BALL_Y + R * 0.92, b.z - R * 0.4);
          vB.set(K.BELT_X, K.BALL_Y + R * 0.92, h.z + R * 0.4);
          const apex = 0.012 + 0.42 * Math.max(0, h.lead - 0.02);
          const half = 0.0017;
          for (let i = 0; i <= ARC_N; i++) {
            const u = i / ARC_N;
            arcPoint(vP, vA, vB, apex, u);
            arcPoint(vT, vA, vB, apex, Math.min(1, u + 0.02)).sub(arcPoint(vC, vA, vB, apex, Math.max(0, u - 0.02)));
            vS.copy(camera.position).sub(vP).cross(vT).normalize().multiplyScalar(half * (0.55 + 0.45 * Math.sin(Math.PI * u)));
            arcPos.set([vP.x + vS.x, vP.y + vS.y, vP.z + vS.z, vP.x - vS.x, vP.y - vS.y, vP.z - vS.z], i * 6);
          }
          arcGeo.attributes.position.needsUpdate = true;
          const fadeArc = clamp01((h.lead - 0.012) / 0.03) * h.opacity;
          arcMat.opacity = 0.85 * fadeArc;
          const u = (s.t * 0.9) % 1;
          arcPoint(bead.position, vA, vB, apex, u);
          beadMat.opacity = fadeArc * Math.min(1, u / 0.12, (1 - u) / 0.12);
        }
      }
      const pz = s.pulse;
      pulse.visible = !!pz;
      if (pz) {
        pulse.position.set(K.BELT_X, K.BELT_TOP + 0.0026, b.phase === 'belt' ? b.z : pz.z);
        pulse.scale.setScalar(K.BALL_R * (1.1 + 1.5 * KIN.smooth(pz.age)));
        pulseMat.opacity = 0.7 * (1 - pz.age) * Math.min(1, pz.age / 0.08) * (b.phase === 'belt' ? 1 : 0);
      }

      camera.aspect = width / height;
      // Elevated three-quarter view: the whole arm, the belt surface, the landing pad and the floor
      // beyond the far roller stay in frame through the entire clock.
      camera.position.set(1.98, 1.38, 0.66);
      camera.lookAt(0.28, 0.285, -0.05);
      camera.updateProjectionMatrix();
      if (renderer.domElement.width !== width || renderer.domElement.height !== height) renderer.setSize(width, height, false);
      renderer.render(world, camera);
      return true;
    }

    renderer.domElement.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      ready = false;
      failed = true;
      clients.forEach(c => c.fail());
    });

    return { renderer, render, load, get ready() { return ready; }, get failed() { return failed; } };
  }

  function loadStudio() {
    if (!studioLoad) {
      studioLoad = new Promise(resolve => {
        requestAnimationFrame(() => setTimeout(() => {
          loadThree()
            .then(() => { studio = createStudio(); })
            .catch(error => { studio = null; console.warn('WebGL unavailable, the SVG fallback stays active.', error); })
            .finally(() => resolve(studio));
        }, 0));
      });
    }
    return studioLoad;
  }

  // Attach a live view to `container`. Returns { set(state), refresh(), ready } or null without WebGL.
  function mount(container, options = {}) {
    if (!canWebGL || studio === null || studio?.failed) return null;
    const canvas = document.createElement('canvas');
    canvas.className = 'robot-live';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let state = null, previous = '', width = 960, height = 600, visible = false, dead = false;
    canvas.width = width;
    canvas.height = height;

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(entries => {
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width < 16 || rect.height < 16) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
        if (w !== width || h !== height) {
          width = w; height = h;
          canvas.width = w; canvas.height = h;
          previous = '';
          draw();
        }
      }).observe(container);
    }

    function draw() {
      const shared = studio;
      if (dead || !state || !visible || !shared?.ready || shared.failed) return;
      const key = `${state.mode}:${Math.round(state.t * 2000)}:${width}x${height}`;
      if (previous === key) return;
      if (shared.render(state, width, height)) {
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(shared.renderer.domElement, 0, 0, width, height);
        previous = key;
        container.classList.add('robot-ready');
      }
    }

    const client = {
      set(next) { state = next; draw(); },
      refresh() { previous = ''; draw(); },
      fail() {
        if (dead) return;
        dead = true;
        clients.delete(client);
        canvas.remove();
        container.classList.remove('robot-ready');
        options.onFail?.();
      },
    };
    let resolveReady;
    client.ready = new Promise(resolve => { resolveReady = resolve; });
    const start = () => {
      if (start.done) return;
      start.done = true;
      loadStudio()
        .then(async shared => {
          if (!shared) { client.fail(); return; }
          await shared.load;
          draw();
        })
        .catch(() => client.fail())
        .finally(resolveReady);
    };
    clients.add(client);
    if (typeof IntersectionObserver === 'function') {
      new IntersectionObserver((entries, io) => {
        if (entries[0].isIntersecting) { start(); io.disconnect(); }
      }, { rootMargin: '60% 0px' }).observe(container);
      new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (visible) draw();
      }, { rootMargin: '160px' }).observe(container);
    } else {
      visible = true;
      start();
    }
    return client;
  }

  window.WMRobotStudio = { mount, canWebGL };
})();
