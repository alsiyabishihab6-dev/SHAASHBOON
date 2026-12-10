#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';

const args = process.argv.slice(2);
const apkArgIdx = args.indexOf('--apk');
const apkPath = apkArgIdx >= 0 ? args[apkArgIdx + 1] : null;
const rootDir = process.cwd();

function logOk(msg) {
  console.log(`✅ ${msg}`);
}

function logInfo(msg) {
  console.log(`ℹ️  ${msg}`);
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

const FORBIDDEN_BUNDLE_PATTERNS = [
  { name: 'AI Studio preview/dev URL', regex: /https?:\/\/ais-(dev|pre)-/i },
  { name: 'Firebase Auth handler', regex: /__\/auth\/handler/i },
  { name: 'Google OAuth endpoint', regex: /accounts\.google\.com\/o\/oauth2/i },
  { name: 'Firebase RTDB URL', regex: /firebaseio\.com/i },
];

function auditWebBundle() {
  const distDir = path.join(rootDir, 'dist');
  assert(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html missing — run npm run build first');
  const files = walkFiles(distDir).filter((f) => /\.(html|js|mjs|css|json)$/i.test(f));
  assert(files.length > 0, 'No built web files found in dist/');
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const rule of FORBIDDEN_BUNDLE_PATTERNS) {
      const m = content.match(rule.regex);
      assert(!m, `Forbidden "${rule.name}" found in ${path.relative(rootDir, file)}: ${m?.[0]}`);
    }
  }
  logOk(`Audited ${files.length} files in dist/: zero preview URLs, zero OAuth/Firebase endpoints.`);

  const viteApiBase = (process.env.VITE_API_BASE_URL || '').trim();
  if (viteApiBase) {
    assert(!/ais-(dev|pre)-/i.test(viteApiBase), `VITE_API_BASE_URL must NOT point to AI Studio dev/preview URL: ${viteApiBase}`);
    logOk(`VITE_API_BASE_URL validated: ${viteApiBase}`);
  } else {
    logInfo('VITE_API_BASE_URL is unset; Release APK will allow in-app server URL configuration cleanly without hardcoded preview URLs.');
  }
}

function auditAndroidSources() {
  const capConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'capacitor.config.json'), 'utf8'));
  assert(!capConfig?.server?.url, 'capacitor.config.json must not hardcode server.url');

  const manifest = fs.readFileSync(
    path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
    'utf8'
  );
  const requiredPerms = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.CHANGE_WIFI_STATE',
    'android.permission.BLUETOOTH_SCAN',
    'android.permission.BLUETOOTH_ADVERTISE',
    'android.permission.BLUETOOTH_CONNECT',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.NEARBY_WIFI_DEVICES',
  ];
  for (const perm of requiredPerms) {
    assert(manifest.includes(perm), `AndroidManifest.xml missing ${perm}`);
  }
  assert(manifest.includes('tools:remove="android:maxSdkVersion"'), 'AndroidManifest.xml must remove AAR maxSdkVersion caps on location permissions');
  assert(manifest.includes('android:usesPermissionFlags="neverForLocation"'), 'AndroidManifest.xml missing neverForLocation flag for Android 12+/13+ Nearby scanning');
  assert(!manifest.includes('auth-callback'), 'Legacy OAuth auth-callback intent-filter must not remain in AndroidManifest.xml');

  const pluginJava = fs.readFileSync(
    path.join(rootDir, 'android/app/src/main/java/com/shaashboon/game/NearbyPlayPlugin.java'),
    'utf8'
  );
  for (const symbol of [
    'ACCESS_COARSE_LOCATION',
    'BLUETOOTH_SCAN',
    'BLUETOOTH_ADVERTISE',
    'BLUETOOTH_CONNECT',
    'NEARBY_WIFI_DEVICES',
    'LocationManagerCompat.isLocationEnabled',
    'isBluetoothEnabled',
    'openAppSettings',
    'openLocationSettings',
    'MISSING_PERMISSION_ACCESS_COARSE_LOCATION',
    'STATUS_RADIO_ERROR',
  ]) {
    assert(pluginJava.includes(symbol), `NearbyPlayPlugin.java missing required check/method: ${symbol}`);
  }
  assert(!pluginJava.includes('STATUS_WIFI_ERROR'), 'NearbyPlayPlugin.java must not reference non-existent ConnectionsStatusCodes.STATUS_WIFI_ERROR');
  assert(
    !(pluginJava.includes('case ConnectionsStatusCodes.MISSING_PERMISSION_ACCESS_WIFI_STATE:') && /\bcase\s+8032\s*:/.test(pluginJava)),
    'NearbyPlayPlugin.java must not duplicate case 8032 alongside MISSING_PERMISSION_ACCESS_WIFI_STATE'
  );

  logOk('Android manifest, Capacitor config, and NearbyPlayPlugin native checks passed.');
}

function findAapt2() {
  const candidates = [];
  const sdkRoot = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '/usr/local/lib/android/sdk';
  const buildToolsDir = path.join(sdkRoot, 'build-tools');
  if (fs.existsSync(buildToolsDir)) {
    const versions = fs.readdirSync(buildToolsDir).sort().reverse();
    for (const v of versions) {
      candidates.push(path.join(buildToolsDir, v, 'aapt2'));
    }
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function auditApkArtifact(file) {
  const absApk = path.resolve(rootDir, file);
  assert(fs.existsSync(absApk), `APK file not found: ${absApk}`);
  const stat = fs.statSync(absApk);
  assert(stat.size > 100_000, `APK file unexpectedly small (${stat.size} bytes): ${absApk}`);
  logOk(`APK artifact present: ${file} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);

  const zipListing = execFileSync('unzip', ['-Z1', absApk], { encoding: 'utf8' })
    .split('\n')
    .filter((line) => line.startsWith('assets/public/') && /\.(html|js|mjs|json)$/i.test(line));
  assert(zipListing.length > 0, 'APK missing assets/public web bundle');
  for (const entry of zipListing) {
    const txt = execFileSync('unzip', ['-p', absApk, entry], { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 });
    for (const rule of FORBIDDEN_BUNDLE_PATTERNS) {
      const m = txt.match(rule.regex);
      assert(!m, `Forbidden "${rule.name}" packaged inside APK entry ${entry}: ${m?.[0]}`);
    }
  }
  logOk(`Scanned ${zipListing.length} packaged web assets inside APK: clean.`);

  const aapt2 = findAapt2();
  if (aapt2) {
    const dump = execFileSync(aapt2, ['dump', 'permissions', absApk], { encoding: 'utf8' });
    for (const perm of [
      'android.permission.INTERNET',
      'android.permission.BLUETOOTH_SCAN',
      'android.permission.BLUETOOTH_ADVERTISE',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.NEARBY_WIFI_DEVICES',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
    ]) {
      assert(dump.includes(perm), `Compiled APK merged manifest missing ${perm}!\n${dump}`);
    }
    logOk('aapt2 dump permissions verified all Bluetooth, Nearby Wi-Fi, and Coarse/Fine Location permissions in final APK.');
  } else {
    logInfo('aapt2 not installed in this environment; skipping compiled APK binary permission dump.');
  }
}

async function waitForHealth(baseUrl, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) return data;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

function connectWs(url, origin) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { Origin: origin } });
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`WebSocket connection timeout: ${url}`));
    }, 6000);
    ws.once('open', () => {
      clearTimeout(timer);
      resolve(ws);
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForMessage(ws, predicate, label, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error(`Timed out waiting for WS message: ${label}`));
    }, timeoutMs);
    function handler(raw) {
      try {
        const parsed = JSON.parse(raw.toString());
        if (predicate(parsed)) {
          clearTimeout(timer);
          ws.off('message', handler);
          resolve(parsed);
        }
      } catch {
        // ignore
      }
    }
    ws.on('message', handler);
  });
}

async function runBackendAndMultiplayerE2E() {
  const testPort = 3400 + Math.floor(Math.random() * 500);
  const tmpDb = path.join(os.tmpdir(), `shaashboon_verify_${process.pid}_${Date.now()}.sqlite`);
  const baseUrl = `http://127.0.0.1:${testPort}`;
  const wsBaseUrl = `ws://127.0.0.1:${testPort}`;
  const nativeOrigin = 'https://localhost';

  const child = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', 'server.ts'],
    {
      cwd: rootDir,
      detached: process.platform !== 'win32',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(testPort),
        DATABASE_PATH: tmpDb,
        CORS_ALLOWED_ORIGINS: 'https://game.shaashboon.test',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let stderrBuf = '';
  child.stderr.on('data', (d) => {
    stderrBuf += d.toString();
  });

  try {
    const health = await waitForHealth(baseUrl);
    assert.equal(health.ok, true);
    assert.equal(health.db, 'sqlite');
    logOk(`Live backend health & SQLite verified on port ${testPort}.`);

    // Test Capacitor WebView Origin CORS headers
    const corsRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: nativeOrigin },
    });
    assert.equal(corsRes.headers.get('access-control-allow-origin'), nativeOrigin);
    assert.equal(corsRes.headers.get('access-control-allow-credentials'), 'true');
    logOk('Capacitor Android Origin (https://localhost) CORS headers verified.');

    // Bootstrap two Guest players
    const reqHeaders = {
      'Content-Type': 'application/json',
      Origin: nativeOrigin,
      'X-Requested-With': 'ShaashboonClient',
    };
    const b1Res = await fetch(`${baseUrl}/api/guest/bootstrap`, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify({}),
    });
    const b1 = await b1Res.json();
    assert(b1.ok && b1.guest?.uid && b1.sessionToken, 'Guest A bootstrap failed');
    assert.match(b1.guest.playerId, /^SHA-[A-Z0-9]{6}$/);

    const b2Res = await fetch(`${baseUrl}/api/guest/bootstrap`, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify({}),
    });
    const b2 = await b2Res.json();
    assert(b2.ok && b2.guest?.uid && b2.sessionToken, 'Guest B bootstrap failed');
    assert.notEqual(b1.guest.uid, b2.guest.uid);

    // Save cloud progress for Guest A and read it back
    const saveRes = await fetch(`${baseUrl}/api/guest/sync`, {
      method: 'POST',
      headers: {
        ...reqHeaders,
        Authorization: `Bearer ${b1.sessionToken}`,
      },
      body: JSON.stringify({
        coins: 456,
        highestUnlockedLevel: 3,
        saveBlob: { coins: 456, highestUnlockedLevel: 3 },
      }),
    });
    const saveData = await saveRes.json();
    assert.equal(saveData.ok, true);
    assert.equal(saveData.guest.coins, 456);

    const meRes = await fetch(`${baseUrl}/api/guest/me`, {
      headers: {
        Origin: nativeOrigin,
        Authorization: `Bearer ${b1.sessionToken}`,
      },
    });
    const meData = await meRes.json();
    assert.equal(meData.ok, true);
    assert.equal(meData.guest.coins, 456);
    logOk('Guest account bootstrap & SQLite cloud save verified.');

    // Connect both via /ws/ecosystem and synchronize a multiplayer room + match launch
    const ws1 = await connectWs(`${wsBaseUrl}/ws/ecosystem?token=${encodeURIComponent(b1.sessionToken)}`, nativeOrigin);
    const ws2 = await connectWs(`${wsBaseUrl}/ws/ecosystem?token=${encodeURIComponent(b2.sessionToken)}`, nativeOrigin);

    try {
      const pongP = waitForMessage(ws1, (m) => m.type === 'platform_pong', 'platform_pong');
      ws1.send(JSON.stringify({ type: 'platform_ping', payload: { ts: Date.now() } }));
      await pongP;

      ws1.send(
        JSON.stringify({
          type: 'platform_register',
          payload: {
            uid: b1.guest.uid,
            authToken: b1.sessionToken,
            currentGame: 'hub',
            statusText: 'جاهز للعب',
          },
        })
      );
      ws2.send(
        JSON.stringify({
          type: 'platform_register',
          payload: {
            uid: b2.guest.uid,
            authToken: b2.sessionToken,
            currentGame: 'hub',
            statusText: 'جاهز للعب',
          },
        })
      );

      const createdP = waitForMessage(ws1, (m) => m.type === 'platform_room_state', 'platform_create_room');
      ws1.send(
        JSON.stringify({
          type: 'platform_create_room',
          payload: {
            authToken: b1.sessionToken,
            gameId: 'shaashboon',
            maxPlayers: 4,
            isPrivate: true,
          },
        })
      );
      const created = await createdP;
      const roomCode = created.payload.roomCode;
      assert(roomCode, 'Missing roomCode from platform_create_room');

      const joined1P = waitForMessage(
        ws1,
        (m) => m.type === 'platform_room_state' && m.payload?.participants?.length === 2,
        'host sees guest join'
      );
      const joined2P = waitForMessage(
        ws2,
        (m) => m.type === 'platform_room_state' && m.payload?.participants?.length === 2,
        'client sees room state'
      );
      ws2.send(
        JSON.stringify({
          type: 'platform_join_room',
          payload: { authToken: b2.sessionToken, roomCode },
        })
      );
      await Promise.all([joined1P, joined2P]);

      const launch1P = waitForMessage(ws1, (m) => m.type === 'platform_match_launch', 'host launch');
      const launch2P = waitForMessage(ws2, (m) => m.type === 'platform_match_launch', 'client launch');
      ws1.send(
        JSON.stringify({
          type: 'platform_start_match',
          payload: { gameId: 'shaashboon' },
        })
      );
      const [l1, l2] = await Promise.all([launch1P, launch2P]);
      assert.equal(l1.payload.launchRoomCode, l2.payload.launchRoomCode);
      logOk(`Online multiplayer room sync + match launch verified across 2 clients (${l1.payload.launchRoomCode}).`);
    } finally {
      ws1.close();
      ws2.close();
    }
  } catch (err) {
    console.error('E2E server stderr:\n', stderrBuf);
    throw err;
  } finally {
    if (child.pid) {
      try {
        if (process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }
    }
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.unlinkSync(`${tmpDb}${suffix}`);
      } catch {
        // ignore
      }
    }
  }
}

async function main() {
  auditWebBundle();
  auditAndroidSources();
  if (apkPath) {
    auditApkArtifact(apkPath);
  }
  await runBackendAndMultiplayerE2E();
  logOk('ALL POST-BUILD VERIFICATION CHECKS PASSED.');
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
