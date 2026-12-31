import {
  ChainsCheckpointDef,
  ChainsDestructibleDef,
  ChainsDestructibleMaterial,
  ChainsPlatformDef,
  ChainsRampDef,
  ChainsSwingingObstacleDef,
  ChainsWindZoneDef,
  ChainsWorldLayout,
} from './chainsWorldData';

export interface PlatformRuntimeState {
  def: ChainsPlatformDef;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface DestructibleRuntimeState {
  def: ChainsDestructibleDef;
  broken: boolean;
  crumbleTimer: number;
  steppedOn: boolean;
}

export interface ObstacleRuntimeState {
  def: ChainsSwingingObstacleDef;
  x: number;
  y: number;
  z: number;
}

export interface ShatterEvent {
  id: string;
  x: number;
  y: number;
  z: number;
  colorHex: number;
  material: ChainsDestructibleMaterial;
}

export interface ChainsPlayerSimState {
  uid: string;
  username: string;
  slotIndex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  climbing: boolean;
  hanging: boolean;
  hangTimer: number;
  impactTimer: number;
  pulling: boolean;
  surfaceFriction: number;
  standingPlatformId: string | null;
}

export interface ChainNode {
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
}

export interface ChainLinkSim {
  aUid: string;
  bUid: string;
  nodes: ChainNode[];
  distance: number;
  tensionRatio: number; // 0..1+
}

export const PLAYER_RADIUS = 0.44;
export const PLAYER_HEIGHT = 1.9;
export const CHAIN_MAX_DIST = 7.6;
export const CHAIN_SLACK_DIST = 5.4;
export const CHAIN_NODE_COUNT = 13;

export function updateWorldDynamics(
  platforms: PlatformRuntimeState[],
  obstacles: ObstacleRuntimeState[],
  destructibles: DestructibleRuntimeState[],
  worldTimeSec: number,
  dt: number
): ShatterEvent[] {
  for (const p of platforms) {
    const prevX = p.x;
    const prevY = p.y;
    const prevZ = p.z;
    const d = p.def;
    let nx = d.x;
    let ny = d.y;
    let nz = d.z;
    if (d.moveAxis && d.moveAmp && d.moveSpeed) {
      const offset = Math.sin(worldTimeSec * d.moveSpeed + (d.movePhase ?? 0)) * d.moveAmp;
      if (d.moveAxis === 'x') nx += offset;
      else if (d.moveAxis === 'y') ny += offset;
      else nz += offset;
    }
    p.x = nx;
    p.y = ny;
    p.z = nz;
    p.dx = nx - prevX;
    p.dy = ny - prevY;
    p.dz = nz - prevZ;
  }

  for (const obs of obstacles) {
    const o = obs.def;
    const angle = Math.sin(worldTimeSec * o.speed + o.phase) * o.maxAngle;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    obs.y = o.pivotY - cosA * o.armLength;
    if (o.axis === 'z') {
      obs.x = o.pivotX + sinA * o.armLength;
      obs.z = o.pivotZ;
    } else {
      obs.x = o.pivotX;
      obs.z = o.pivotZ + sinA * o.armLength;
    }
  }

  const timerShatters: ShatterEvent[] = [];
  for (const d of destructibles) {
    if (d.broken || !d.steppedOn) continue;
    d.crumbleTimer += dt;
    if (d.crumbleTimer >= 0.42) {
      d.broken = true;
      timerShatters.push({
        id: d.def.id,
        x: d.def.x,
        y: d.def.y - d.def.h * 0.5,
        z: d.def.z,
        colorHex: d.def.colorHex,
        material: d.def.material,
      });
    }
  }
  return timerShatters;
}

export interface LocalMoveInput {
  moveForward: number; // -1..1
  moveRight: number; // -1..1
  sprint: boolean;
  jumpJustPressed: boolean;
  pullHeld: boolean;
}

export function stepLocalPlayerPhysics(
  player: ChainsPlayerSimState,
  input: LocalMoveInput,
  dt: number,
  platforms: PlatformRuntimeState[],
  ramps: ChainsRampDef[],
  destructibles: DestructibleRuntimeState[],
  windZones: ChainsWindZoneDef[],
  obstacles: ObstacleRuntimeState[],
  moveSensitivity = 1.0
): {
  steppedSurface: string | null;
  jumped: boolean;
  bounced: boolean;
  hitLava: boolean;
  impactIntensity: number;
  shattered: ShatterEvent[];
} {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  let steppedSurface: string | null = null;
  let jumped = false;
  let bounced = false;
  let hitLava = false;
  const shattered: ShatterEvent[] = [];

  player.climbing = false;
  if (player.impactTimer > 0) {
    player.impactTimer = Math.max(0, player.impactTimer - clampedDt);
  }

  // Carry along standing moving platform
  if (player.grounded && player.standingPlatformId) {
    const plat = platforms.find((p) => p.def.id === player.standingPlatformId);
    if (plat) {
      player.x += plat.dx;
      player.y += plat.dy;
      player.z += plat.dz;
    }
  }

  // Wind forces
  for (const wz of windZones) {
    if (
      Math.abs(player.x - wz.x) <= wz.w * 0.5 &&
      Math.abs(player.y + 0.9 - wz.y) <= wz.h * 0.5 &&
      Math.abs(player.z - wz.z) <= wz.d * 0.5
    ) {
      player.vx += wz.forceX * clampedDt * 2.1;
      player.vy += wz.forceY * clampedDt * 2.1;
      player.vz += wz.forceZ * clampedDt * 2.1;
    }
  }

  // Camera-relative world movement direction (yaw=0 looks toward -Z)
  const sinY = Math.sin(player.yaw);
  const cosY = Math.cos(player.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let wishX = fwdX * input.moveForward + rightX * input.moveRight;
  let wishZ = fwdZ * input.moveForward + rightZ * input.moveRight;
  const wishMag = Math.hypot(wishX, wishZ);
  if (wishMag > 1e-4) {
    const scale = Math.min(1, wishMag) / wishMag;
    wishX *= scale;
    wishZ *= scale;
  }

  const maxSpeed = (input.sprint ? 8.3 : 5.9) * Math.max(0.65, Math.min(1.4, moveSensitivity));
  const accelRate = player.grounded ? 16 * Math.max(0.18, player.surfaceFriction) : 5.8;
  const dragRate = player.grounded ? 12 * Math.max(0.12, player.surfaceFriction) : 1.7;

  if (wishMag > 0.05) {
    const targetVx = wishX * maxSpeed;
    const targetVz = wishZ * maxSpeed;
    const blend = Math.min(1, accelRate * clampedDt);
    player.vx += (targetVx - player.vx) * blend;
    player.vz += (targetVz - player.vz) * blend;
  } else {
    const damp = Math.exp(-dragRate * clampedDt);
    player.vx *= damp;
    player.vz *= damp;
  }

  if (player.grounded && !player.hanging && input.jumpJustPressed) {
    player.vy = 10.6;
    player.grounded = false;
    player.standingPlatformId = null;
    jumped = true;
  }

  // Gravity (gentler when hanging on taut chain)
  const gravity = player.hanging ? 8.5 : 23.5;
  player.vy -= gravity * clampedDt;
  if (player.vy < -28) player.vy = -28;

  const preCollideVy = player.vy;
  const preHorizSpeed = Math.hypot(player.vx, player.vz);

  // Integrate
  player.x += player.vx * clampedDt;
  player.y += player.vy * clampedDt;
  player.z += player.vz * clampedDt;

  const prevGrounded = player.grounded;
  player.grounded = false;
  player.surfaceFriction = 1.0;
  player.standingPlatformId = null;

  // 1. Resolve solid platform AABB collisions
  for (const plat of platforms) {
    const hw = plat.def.w * 0.5 + PLAYER_RADIUS;
    const hd = plat.def.d * 0.5 + PLAYER_RADIUS;
    const topY = plat.y + plat.def.h * 0.5;
    const botY = plat.y - plat.def.h * 0.5;

    const dx = player.x - plat.x;
    const dz = player.z - plat.z;
    if (Math.abs(dx) >= hw || Math.abs(dz) >= hd) continue;

    if (player.y + PLAYER_HEIGHT <= botY || player.y >= topY + 0.06) continue;

    if (plat.def.isHazard) {
      hitLava = true;
      continue;
    }

    const penTop = topY - player.y;
    const penBot = player.y + PLAYER_HEIGHT - botY;
    const penX = hw - Math.abs(dx);
    const penZ = hd - Math.abs(dz);

    if (penTop >= -0.08 && penTop <= 0.62 && player.vy <= 2.6) {
      player.y = topY;
      if (plat.def.bounceVel && plat.def.bounceVel > 0) {
        player.vy = plat.def.bounceVel;
        player.grounded = false;
        bounced = true;
      } else {
        player.vy = 0;
        player.grounded = true;
        player.hanging = false;
        player.hangTimer = 0;
        player.surfaceFriction = plat.def.friction ?? 1.0;
        player.standingPlatformId = plat.def.id;
        steppedSurface = plat.def.material;
      }
      continue;
    }

    if (penBot < penX && penBot < penZ && player.vy > 0 && penBot < 0.65) {
      player.y = botY - PLAYER_HEIGHT;
      player.vy = Math.min(0, player.vy);
      continue;
    }

    if (penX < penZ) {
      player.x += dx >= 0 ? penX : -penX;
      player.vx = 0;
    } else {
      player.z += dz >= 0 ? penZ : -penZ;
      player.vz = 0;
    }
  }

  // 2. Resolve sloped Ramp collisions (safe, snag-free climbing replacing ladders)
  for (const r of ramps) {
    const hdx = r.x1 - r.x0;
    const hdz = r.z1 - r.z0;
    const horizLen = Math.hypot(hdx, hdz);
    if (horizLen < 0.01) continue;
    const ux = hdx / horizLen;
    const uz = hdz / horizLen;
    const sx = -uz;
    const sz = ux;

    const rx = player.x - r.x0;
    const rz = player.z - r.z0;
    const along = rx * ux + rz * uz;
    const perp = rx * sx + rz * sz;

    const halfW = r.width * 0.5 + PLAYER_RADIUS;
    if (along < -PLAYER_RADIUS * 0.65 || along > horizLen + PLAYER_RADIUS * 0.65 || Math.abs(perp) >= halfW) {
      continue;
    }

    const t = Math.max(0, Math.min(1, along / horizLen));
    const surfY = r.y0 + (r.y1 - r.y0) * t;
    const botY = surfY - r.thickness;

    // Standing / ascending / descending smoothly along ramp slope
    const snapDownAllowance = prevGrounded ? 0.34 : 0.08;
    if (player.y <= surfY + snapDownAllowance && player.y >= surfY - 1.15 && player.vy <= 3.2) {
      player.y = surfY;
      player.vy = 0;
      player.grounded = true;
      player.hanging = false;
      player.hangTimer = 0;
      player.surfaceFriction = r.friction ?? 1.0;
      steppedSurface = r.material;
    } else if (player.y + PLAYER_HEIGHT > botY && player.y < surfY - 0.6 && player.vy > 0) {
      player.y = botY - PLAYER_HEIGHT;
      player.vy = Math.min(0, player.vy);
    }
  }

  // 3. Resolve Destructible props & slabs (shatter on hard impact / fast hit / step crumble)
  for (const d of destructibles) {
    if (d.broken) continue;
    const def = d.def;
    const hw = def.w * 0.5 + PLAYER_RADIUS;
    const hd = def.d * 0.5 + PLAYER_RADIUS;
    const topY = def.y;
    const botY = def.y - def.h;

    const dx = player.x - def.x;
    const dz = player.z - def.z;
    if (Math.abs(dx) >= hw || Math.abs(dz) >= hd) continue;
    if (player.y + PLAYER_HEIGHT <= botY || player.y >= topY + 0.06) continue;

    const penTop = topY - player.y;
    const hardImpact = !prevGrounded && preCollideVy <= -9.2;
    const fastCharge = preHorizSpeed >= 4.4;

    if (def.mode === 'shatter_on_impact' && (hardImpact || fastCharge)) {
      d.broken = true;
      shattered.push({
        id: def.id,
        x: def.x,
        y: def.y - def.h * 0.5,
        z: def.z,
        colorHex: def.colorHex,
        material: def.material,
      });
      continue;
    }

    if (penTop >= -0.06 && penTop <= 0.62 && player.vy <= 2.6) {
      player.y = topY;
      player.vy = 0;
      player.grounded = true;
      player.hanging = false;
      player.hangTimer = 0;
      steppedSurface = def.material === 'cracked_stone' ? 'rock' : 'wood';
      if (def.mode === 'crumble_on_step') {
        d.steppedOn = true;
      }
      continue;
    }

    const penX = hw - Math.abs(dx);
    const penZ = hd - Math.abs(dz);
    if (penX < penZ) {
      player.x += dx >= 0 ? penX : -penX;
      player.vx = 0;
    } else {
      player.z += dz >= 0 ? penZ : -penZ;
      player.vz = 0;
    }
  }

  // 4. Swinging obstacle collision
  for (const obs of obstacles) {
    const cx = player.x;
    const cy = player.y + 0.95;
    const cz = player.z;
    const dx = cx - obs.x;
    const dy = cy - obs.y;
    const dz = cz - obs.z;
    const dist = Math.hypot(dx, dy, dz);
    const minD = obs.def.radius + PLAYER_RADIUS;
    if (dist > 0.001 && dist < minD) {
      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;
      const push = minD - dist;
      player.x += nx * push;
      player.y += Math.max(0, ny * push * 0.5);
      player.z += nz * push;
      player.vx += nx * 7.2;
      player.vy = Math.max(player.vy, 3.8);
      player.vz += nz * 7.2;
      player.grounded = false;
    }
  }

  // 5. Hard fall landing impact detection
  let impactIntensity = 0;
  if (player.grounded && !prevGrounded) {
    if (!steppedSurface) steppedSurface = 'rock';
    if (preCollideVy <= -10.5) {
      impactIntensity = Math.min(1, (-preCollideVy - 10.5) / 14);
      player.impactTimer = 0.25;
    }
  }

  player.pulling = input.pullHeld;

  return {
    steppedSurface,
    jumped,
    bounced,
    hitLava,
    impactIntensity,
    shattered,
  };
}

/**
 * Push a chain node out of solid platforms so chains drape cleanly over ledges instead of clipping.
 */
function resolveChainNodeCollision(node: ChainNode, platforms: PlatformRuntimeState[]): void {
  const pad = 0.08;
  for (const p of platforms) {
    if (p.def.isHazard) continue;
    const hw = p.def.w * 0.5 + pad;
    const hd = p.def.d * 0.5 + pad;
    const topY = p.y + p.def.h * 0.5 + pad;
    const botY = p.y - p.def.h * 0.5 - pad;
    const dx = node.x - p.x;
    const dz = node.z - p.z;
    if (Math.abs(dx) < hw && Math.abs(dz) < hd && node.y > botY && node.y < topY) {
      const penTop = topY - node.y;
      const penX = hw - Math.abs(dx);
      const penZ = hd - Math.abs(dz);
      if (penTop <= penX && penTop <= penZ) {
        node.y = topY;
      } else if (penX < penZ) {
        node.x += dx >= 0 ? penX : -penX;
      } else {
        node.z += dz >= 0 ? penZ : -penZ;
      }
    }
  }
}

export function createChainNodesBetween(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): ChainNode[] {
  const nodes: ChainNode[] = [];
  for (let i = 0; i < CHAIN_NODE_COUNT; i++) {
    const t = i / (CHAIN_NODE_COUNT - 1);
    const sag = Math.sin(t * Math.PI) * 0.45;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t - sag;
    const z = az + (bz - az) * t;
    nodes.push({ x, y, z, prevX: x, prevY: y, prevZ: z });
  }
  return nodes;
}

/**
 * Steps 3D Verlet chain physics + spring/hanging/rescue forces between two linked players.
 */
export function stepVerletChain(
  chain: ChainLinkSim,
  playerA: ChainsPlayerSimState,
  playerB: ChainsPlayerSimState,
  localUid: string,
  dt: number,
  platforms: PlatformRuntimeState[]
): void {
  const clampedDt = Math.min(0.033, Math.max(0.001, dt));
  const anchorAY = playerA.y + 0.96;
  const anchorBY = playerB.y + 0.96;

  const dx = playerB.x - playerA.x;
  const dy = anchorBY - anchorAY;
  const dz = playerB.z - playerA.z;
  const dist = Math.hypot(dx, dy, dz);
  chain.distance = dist;
  chain.tensionRatio = Math.min(1.4, Math.max(0, (dist - 1.5) / (CHAIN_MAX_DIST - 1.5)));

  const nodes = chain.nodes;
  if (nodes.length !== CHAIN_NODE_COUNT) {
    chain.nodes = createChainNodesBetween(
      playerA.x,
      anchorAY,
      playerA.z,
      playerB.x,
      anchorBY,
      playerB.z
    );
    return;
  }

  nodes[0].x = playerA.x;
  nodes[0].y = anchorAY;
  nodes[0].z = playerA.z;
  nodes[0].prevX = playerA.x;
  nodes[0].prevY = anchorAY;
  nodes[0].prevZ = playerA.z;

  const lastIdx = nodes.length - 1;
  nodes[lastIdx].x = playerB.x;
  nodes[lastIdx].y = anchorBY;
  nodes[lastIdx].z = playerB.z;
  nodes[lastIdx].prevX = playerB.x;
  nodes[lastIdx].prevY = anchorBY;
  nodes[lastIdx].prevZ = playerB.z;

  const gravTerm = -15.5 * clampedDt * clampedDt;
  const damping = 0.94;
  for (let i = 1; i < lastIdx; i++) {
    const n = nodes[i];
    const vx = (n.x - n.prevX) * damping;
    const vy = (n.y - n.prevY) * damping;
    const vz = (n.z - n.prevZ) * damping;
    n.prevX = n.x;
    n.prevY = n.y;
    n.prevZ = n.z;
    n.x += vx;
    n.y += vy + gravTerm;
    n.z += vz;
  }

  const restSegLen = (CHAIN_MAX_DIST * 0.92) / (nodes.length - 1);
  for (let iter = 0; iter < 5; iter++) {
    nodes[0].x = playerA.x;
    nodes[0].y = anchorAY;
    nodes[0].z = playerA.z;
    nodes[lastIdx].x = playerB.x;
    nodes[lastIdx].y = anchorBY;
    nodes[lastIdx].z = playerB.z;

    for (let i = 0; i < lastIdx; i++) {
      const n1 = nodes[i];
      const n2 = nodes[i + 1];
      const sdx = n2.x - n1.x;
      const sdy = n2.y - n1.y;
      const sdz = n2.z - n1.z;
      const sLen = Math.hypot(sdx, sdy, sdz) || 0.0001;
      const diff = (sLen - restSegLen) / sLen;
      if (diff > 0) {
        const w1 = i === 0 ? 0 : 0.5;
        const w2 = i + 1 === lastIdx ? 0 : 0.5;
        const wSum = w1 + w2;
        if (wSum > 0) {
          const corrX = sdx * diff;
          const corrY = sdy * diff;
          const corrZ = sdz * diff;
          n1.x += corrX * (w1 / wSum);
          n1.y += corrY * (w1 / wSum);
          n1.z += corrZ * (w1 / wSum);
          n2.x -= corrX * (w2 / wSum);
          n2.y -= corrY * (w2 / wSum);
          n2.z -= corrZ * (w2 / wSum);
        }
      }
    }

    if (iter === 2 || iter === 4) {
      for (let i = 1; i < lastIdx; i++) {
        resolveChainNodeCollision(nodes[i], platforms);
      }
    }
  }

  const localIsA = playerA.uid === localUid;
  const localIsB = playerB.uid === localUid;
  if (!localIsA && !localIsB) return;

  const me = localIsA ? playerA : playerB;
  const partner = localIsA ? playerB : playerA;

  const toPartnerX = partner.x - me.x;
  const toPartnerY = partner.y - me.y;
  const toPartnerZ = partner.z - me.z;
  const pDist = Math.hypot(toPartnerX, toPartnerY, toPartnerZ) || 0.001;
  const dirX = toPartnerX / pDist;
  const dirY = toPartnerY / pDist;
  const dirZ = toPartnerZ / pDist;

  if (
    !me.grounded &&
    toPartnerY > 2.2 &&
    pDist >= CHAIN_SLACK_DIST * 0.9 &&
    partner.grounded
  ) {
    me.hanging = true;
    me.hangTimer += clampedDt;
  } else if (me.grounded) {
    me.hanging = false;
    me.hangTimer = 0;
  }

  if (pDist > CHAIN_SLACK_DIST) {
    const excess = pDist - CHAIN_SLACK_DIST;
    const springK = partner.grounded ? 22.0 : 12.5;
    me.vx += dirX * excess * springK * clampedDt;
    me.vy += dirY * excess * springK * clampedDt;
    me.vz += dirZ * excess * springK * clampedDt;
  }

  if (me.hanging && partner.pulling && toPartnerY > 0.4) {
    me.vx += dirX * 14.0 * clampedDt;
    me.vy += Math.max(8.5, dirY * 18.0) * clampedDt;
    me.vz += dirZ * 14.0 * clampedDt;
  }

  if (pDist > CHAIN_MAX_DIST) {
    const over = pDist - CHAIN_MAX_DIST;
    const myWeight = me.grounded ? 0.35 : 0.88;
    me.x += dirX * over * myWeight;
    me.y += dirY * over * myWeight;
    me.z += dirZ * over * myWeight;
    const outSpeed = -(me.vx * dirX + me.vy * dirY + me.vz * dirZ);
    if (outSpeed > 0) {
      me.vx += dirX * outSpeed * 0.85;
      me.vy += dirY * outSpeed * 0.85;
      me.vz += dirZ * outSpeed * 0.85;
    }
  }
}

export function getActiveFallFloorY(
  layout: ChainsWorldLayout,
  checkpointIndex: number
): number {
  const cp: ChainsCheckpointDef =
    layout.checkpoints[Math.min(checkpointIndex, layout.checkpoints.length - 1)] ??
    layout.checkpoints[0];
  return cp.y - 18.5;
}
