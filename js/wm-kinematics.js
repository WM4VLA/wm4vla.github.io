// WM4VLA Act 01: closed-form Franka Panda kinematics and the conveyor-picking choreography.
// Everything here is a pure function of the shared clock t (in control steps), so the figure can be
// scrubbed forward and backward with no hidden state. Coordinates are three.js world metres:
// X from the robot base toward the belt, Y up, Z along the belt. The ball travels toward -Z.
//
// Inverse kinematics. With joint 3 and joint 5 held at zero the Panda is a planar chain inside the
// vertical plane selected by joint 1. Joints 2 and 4 solve a two-link reach to the wrist centre,
// joint 6 keeps the tool axis vertical and joint 7 keeps the parallel jaws along the belt:
//   q1 = atan2(y, x)                         shoulder yaw
//   q2 = gamma - acos(...) - alpha1          elbow-up planar reach
//   q4 = q2 - (gamma + acos(...) + alpha2)
//   q6 = q2 - q4                             tool axis straight down
//   q7 = q1 + pi/4                           jaws parallel to the belt
// The solution is exact. It was checked against forward
// kinematics of assets/robot/panda-q.json to below 1e-12 m over the whole clock.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WMKin = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- Panda geometry (metres, from panda.xml) ----------
  const D1 = 0.333, D3 = 0.316, A4 = 0.0825, D5 = 0.384, A7 = 0.088, FLANGE = 0.107, TCP = 0.1034;
  const L1 = Math.hypot(D3, A4), ALPHA1 = Math.atan2(A4, D3);
  const L2 = Math.hypot(D5, A4), ALPHA2 = Math.atan2(A4, D5);
  const TOOL = FLANGE + TCP;
  const LIMITS = [[-2.8973, 2.8973], [-1.7628, 1.7628], [-2.8973, 2.8973], [-3.0718, -0.0698], [-2.8973, 2.8973], [-0.0175, 3.7525], [-2.8973, 2.8973]];

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, w) => a + (b - a) * w;
  const minJerk = u => { u = clamp(u); return u * u * u * (10 - 15 * u + 6 * u * u); };
  const seg = (a, b, p) => minJerk((p - a) / (b - a));
  const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };

  // Tool-down pose for a tool centre point at three.js world (x, y, z). Returns seven joint angles.
  function ik(x, y, z) {
    const mx = x, my = -z, mz = y;                    // three.js -> MuJoCo (z up)
    const q1 = Math.atan2(my, mx);
    const rho = Math.hypot(mx, my) - A7;               // wrist centre, radial
    const zeta = mz + TOOL - D1;                       // wrist centre, above the shoulder
    const dist = clamp(Math.hypot(rho, zeta), Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4);
    const gamma = Math.atan2(rho, zeta);               // from vertical, positive forward
    const a = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
    const b = Math.acos(clamp((L2 * L2 + dist * dist - L1 * L1) / (2 * L2 * dist), -1, 1));
    const q2 = gamma - a - ALPHA1;
    const phi = gamma + b + ALPHA2;                    // forearm angle from vertical
    const q4 = q2 - phi;
    return [q1, q2, 0, q4, 0, q2 - q4, q1 + Math.PI / 4];
  }

  // ---------- Scene constants ----------
  const K = {
    SPAN: 24,                 // control steps shown on the shared clock
    BELT_X: 0.53, BELT_TOP: 0.042, Z_ENTRY: 0.36, Z_END: -0.30, ROLLER_R: 0.019,
    V: 0.034,                 // belt travel per control step
    BALL_R: 0.032,
    PAD_X: 0.30, PAD_Z: 0.20, PAD_TOP: 0.012,
    HOME: [0.43, 0.29, 0.12],
    FINGER_OPEN: 0.04,
    D: 3, H: 5,               // schematic VLA delay and forecast horizon, the d = 3 -> h = 5 pair
    S: 5,                     // schematic execution horizon between replans
    WM_MS: 31.3, VLA_MS: 63.7,
    LATCH_P: 11.3, RELEASE_P: 19.3,
    WINDOW: [10.5, 12.1],     // nominal grasp window on the clock
    GRAVITY: 1.73,            // m per step^2 at 0.42 s per step
  };
  K.BALL_Y = K.BELT_TOP + K.BALL_R;
  K.PAD_Y = K.PAD_TOP + K.BALL_R;
  K.T_EDGE = (K.Z_ENTRY - K.Z_END) / K.V;             // the ball reaches the far roller
  K.WM_SHARE = K.WM_MS / (K.WM_MS + K.VLA_MS);        // share of one forecast-then-act cycle
  // Forecast-then-act boundaries for WM4VLA: the last one coincides with the grasp.
  K.B0 = K.LATCH_P - 2 * K.H;

  const ballZ = t => K.Z_ENTRY - K.V * t;

  // ---------- Tool path as a function of task progress p ----------
  // zref(p) is where the policy believes the ball is while it is at progress p.
  const HOVER_Y = 0.165, LIFT_Y = 0.25;
  function toolPath(p, zref, carry) {
    const [hx, hy, hz] = K.HOME;
    // Height: home -> hover -> grasp -> lift -> place -> home.
    let y = lerp(hy, HOVER_Y, seg(1, 7, p));
    y = lerp(y, K.BALL_Y, seg(7, 10.3, p));
    y = lerp(y, LIFT_Y, seg(11.5, 14, p));
    // Along the belt: converge on the believed ball, then decelerate out of belt tracking.
    const pt = Math.min(p, 11.5);
    let z = lerp(hz, zref(pt), seg(1, 7, pt));
    if (p > 11.5) z -= K.V * 0.8 * (1 - Math.exp(-(p - 11.5) / 0.8));
    let x = lerp(hx, K.BELT_X, seg(1, 6, p));
    let grip = seg(10.5, 11.3, p);
    if (carry) {
      const w = seg(14, 17.4, p);
      x = lerp(x, K.PAD_X, w); z = lerp(z, K.PAD_Z, w);
      y = lerp(y, K.PAD_Y, seg(17.2, 19, p));
      grip *= 1 - seg(19.0, 19.6, p);
      const back = seg(19.8, 22.6, p);
      x = lerp(x, hx, back); y = lerp(y, hy, back); z = lerp(z, hz, back);
    } else {
      const back = seg(14.4, 18.4, p);
      x = lerp(x, hx, back); y = lerp(y, hy, back); z = lerp(z, hz, back);
      grip *= 1 - seg(14.4, 15.6, p);
    }
    return { x, y, z, grip };
  }

  // ---------- A missed ball: off the far roller, down to the floor, two bounces and a short roll ----------
  const FALL = (() => {
    const rho = K.ROLLER_R + K.BALL_R, cy = K.BELT_TOP - K.ROLLER_R;
    const w0 = K.V / rho, acc = 7.5, thA = 0.78;
    const tA = (-w0 + Math.sqrt(w0 * w0 + 2 * acc * thA)) / acc;
    const wA = w0 + acc * tA;
    const zA = K.Z_END - rho * Math.sin(thA), yA = cy + rho * Math.cos(thA);
    const vz = -rho * wA * Math.cos(thA), vy0 = -rho * wA * Math.sin(thA);
    const G = K.GRAVITY, floor = K.BALL_R;
    const tB = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * (yA - floor))) / G;
    const vImpact = Math.abs(vy0 - G * tB);
    const hops = [];
    let t0 = tA + tB, z0 = zA + vz * tB, v = vImpact, vzz = vz;
    for (let i = 0; i < 2; i++) {
      v *= 0.46; vzz *= 0.72;
      const dur = 2 * v / G;
      hops.push({ t0, z0, v, vz: vzz, dur });
      t0 += dur; z0 += vzz * dur;
    }
    return { rho, cy, w0, acc, tA, zA, yA, vz, vy0, tB, hops, tRoll: t0, zRoll: z0, vRoll: vzz * 0.8, tau: 0.55, G, floor };
  })();
  K.T_LAND = K.T_EDGE + FALL.tA + FALL.tB;

  function freeBall(t) {
    const z = ballZ(t), R = K.BALL_R;
    if (z >= K.Z_END) {
      const opacity = smooth((K.Z_ENTRY + 0.012 - z) / 0.05);
      return { x: K.BELT_X, y: K.BALL_Y, z, spin: 0, opacity, surface: K.BELT_TOP, phase: 'belt' };
    }
    const tau = t - K.T_EDGE, F = FALL;
    if (tau < F.tA) {
      const th = F.w0 * tau + 0.5 * F.acc * tau * tau;
      return { x: K.BELT_X, y: F.cy + F.rho * Math.cos(th), z: K.Z_END - F.rho * Math.sin(th), spin: -th * F.rho / R, opacity: 1, surface: 0, phase: 'tip' };
    }
    const spinA = -0.78 * F.rho / R;
    const tb = tau - F.tA;
    if (tb < F.tB) {
      return { x: K.BELT_X, y: F.yA + F.vy0 * tb - 0.5 * F.G * tb * tb, z: F.zA + F.vz * tb, spin: spinA - 9 * tb, opacity: 1, surface: 0, phase: 'fall' };
    }
    const spinB = spinA - 9 * F.tB;
    for (const h of F.hops) {
      const th = tau - h.t0;
      if (th < h.dur) {
        return { x: K.BELT_X, y: F.floor + h.v * th - 0.5 * F.G * th * th, z: h.z0 + h.vz * th, spin: spinB + (h.z0 + h.vz * th - (F.zA + F.vz * F.tB)) / R, opacity: 1, surface: 0, phase: 'bounce' };
      }
    }
    const tr = tau - F.tRoll;
    const zr = F.zRoll + F.vRoll * F.tau * (1 - Math.exp(-tr / F.tau));
    return { x: K.BELT_X, y: F.floor, z: zr, spin: spinB + (zr - (F.zA + F.vz * F.tB)) / R, opacity: 1, surface: 0, phase: 'rest' };
  }

  // ---------- The three controllers ----------
  // Sync alternates a stall of D steps with S executed steps, so progress is stop-and-go.
  function syncState(t) {
    const cyc = K.D + K.S, k = Math.floor(t / cyc), u = t - k * cyc;
    const stalled = u < K.D;
    const e = stalled ? 0 : (u - K.D) / K.S;
    return { k, stalled, u, e, p: K.S * k + K.S * minJerk(e) };
  }
  const invMinJerk = target => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (minJerk(mid) < target) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };
  // Clock time at which Sync reaches progress p.
  function syncTimeOf(p) {
    const k = Math.min(Math.floor(p / K.S), Math.ceil(K.SPAN / (K.D + K.S)));
    return k * (K.D + K.S) + K.D + K.S * invMinJerk((p - K.S * k) / K.S);
  }
  K.SYNC_LATCH_T = syncTimeOf(K.LATCH_P);

  const MODES = {
    ours: { carry: true, progress: t => t, zref: p => ballZ(p) },
    async: { carry: false, progress: t => t, zref: p => ballZ(p - K.D) },
    // During each executed chunk the believed ball catches up from 2D steps stale to D steps stale.
    sync: { carry: false, progress: t => syncState(t).p, zref: p => ballZ((1 + K.D / K.S) * p - K.D - 0.6) },
  };

  // Full scene state at clock t for one controller.
  function sim(mode, t) {
    const M = MODES[mode] || MODES.ours;
    t = clamp(t, 0, K.SPAN);
    const p = M.progress(t);
    const tool = toolPath(p, M.zref, M.carry);
    const closed = M.carry ? K.BALL_R - 0.0012 : 0.0025;
    const finger = lerp(K.FINGER_OPEN, closed, tool.grip);
    const out = { mode, t, p, tool, q: ik(tool.x, tool.y, tool.z), finger, carry: M.carry };

    // Ball
    if (M.carry && p >= K.LATCH_P) {
      out.ball = p < K.RELEASE_P
        ? { x: tool.x, y: tool.y, z: tool.z, spin: 0, opacity: 1, surface: Math.abs(tool.x - K.BELT_X) < 0.085 ? K.BELT_TOP : (Math.hypot(tool.x - K.PAD_X, tool.z - K.PAD_Z) < 0.06 ? K.PAD_TOP : 0), phase: 'held' }
        : { x: K.PAD_X, y: K.PAD_Y, z: K.PAD_Z, spin: 0, opacity: 1, surface: K.PAD_TOP, phase: 'placed' };
    } else out.ball = freeBall(t);

    // What the policy plans from.
    if (mode === 'ours') {
      // The forecast sits where the ball will be at the next chunk boundary and the ball rolls into it.
      let holo = null;
      if (t < K.LATCH_P) {
        const j = Math.max(0, Math.floor((t - K.B0) / K.H) + 1);
        const next = K.B0 + j * K.H, prev = next - K.H;
        const since = t - prev, left = next - t;
        holo = { z: ballZ(next), lead: K.V * left, opacity: smooth(since / 0.7) * smooth((K.Z_ENTRY - ballZ(next)) / 0.03 + 1), merge: 1 - smooth(left / 0.6), next };
      }
      out.holo = holo;
      out.pulse = t < K.LATCH_P + 1.2 ? (() => {
        // A soft ring where the ball met the previous forecast.
        const j = Math.floor((t - K.B0) / K.H);
        const at = K.B0 + j * K.H;
        return j >= 0 && t - at < 1.2 ? { age: (t - at) / 1.2, z: ballZ(at), y: K.BALL_Y } : null;
      })() : null;
      const cyc = ((t - K.B0) % K.H + K.H) % K.H / K.H;
      out.stage = { cyc, wm: clamp(cyc / K.WM_SHARE), vla: clamp((cyc - K.WM_SHARE) / (1 - K.WM_SHARE)), emit: cyc < 0.14 && t >= K.B0, moving: p > 1 && p < 22.6 };
      out.status = p >= K.RELEASE_P ? ['done', 'Placed'] : p >= K.LATCH_P ? ['hit', 'Aligned grasp'] : ['forecast', 'Forecasting'];
      out.result = p >= K.RELEASE_P ? 'Placed' : p >= K.LATCH_P ? 'Picked' : '';
    } else {
      const believed = M.zref(Math.min(p, 12.2));
      const gone = mode === 'async' ? smooth((t - 12.0) / 1.2) : smooth((p - 11.9) / 0.9);
      out.ghost = { z: believed, opacity: smooth((K.Z_ENTRY + 0.005 - believed) / 0.04) * (1 - gone) };
      const landed = t >= K.T_LAND;
      if (mode === 'async') {
        // Each chunk is planned from an observation D steps before it starts.
        const cyc = ((t - K.B0) % K.S + K.S) % K.S;
        out.stage = { cyc: cyc / K.S, vla: clamp((cyc - (K.S - K.D)) / K.D), emit: cyc < 0.7 && t >= K.B0, idle: cyc < K.S - K.D, moving: p > 1 && p < 18.4 };
        out.status = landed ? ['missed', 'Dropped'] : p >= K.LATCH_P ? ['missed', 'Empty grasp'] : ['stale', 'Stale obs'];
        out.result = landed ? 'Dropped' : p >= K.LATCH_P ? 'Missed' : '';
      } else {
        const s = syncState(t);
        out.stage = { cyc: s.u / (K.D + K.S), vla: s.stalled ? s.u / K.D : 1, exec: s.e, stalled: s.stalled, emit: !s.stalled && s.e < 0.14, moving: !s.stalled && p > 1 && p < 18.4 };
        out.status = landed ? ['missed', 'Dropped'] : p >= K.LATCH_P ? ['missed', 'Too late'] : s.stalled ? ['stall', `Stalled ${K.VLA_MS} ms`] : ['exec', 'Executing'];
        out.result = landed ? 'Dropped' : p >= K.LATCH_P ? 'Late' : '';
      }
    }
    return out;
  }

  // Tape layout for the shared timeline: [start, end, kind] in control steps.
  function tape(mode) {
    const cells = [];
    if (mode === 'sync') {
      for (let a = 0; a < K.SPAN; a += K.D + K.S) {
        cells.push([a, Math.min(K.SPAN, a + K.D), 'stall']);
        if (a + K.D < K.SPAN) cells.push([a + K.D, Math.min(K.SPAN, a + K.D + K.S), 'exec']);
      }
    } else if (mode === 'async') {
      for (let b = K.B0 - K.S; b < K.SPAN; b += K.S) {
        cells.push([b, b + K.S - K.D, 'idle'], [b + K.S - K.D, b + K.S, 'vla']);
      }
    } else {
      for (let b = K.B0 - K.H; b < K.SPAN; b += K.H) {
        cells.push([b, b + K.H * K.WM_SHARE, 'wm'], [b + K.H * K.WM_SHARE, b + K.H, 'vla']);
      }
    }
    return cells.map(([a, b, kind]) => [clamp(a, 0, K.SPAN), clamp(b, 0, K.SPAN), kind]).filter(c => c[1] - c[0] > 1e-6);
  }
  const latchTime = mode => mode === 'sync' ? K.SYNC_LATCH_T : K.LATCH_P;

  return { ik, sim, tape, latchTime, ballZ, freeBall, toolPath, K, LIMITS, clamp, lerp, minJerk, smooth };
});
