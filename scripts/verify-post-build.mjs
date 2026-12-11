#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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
  { name: 'VITE_API_BASE_URL reference', regex: /VITE_API_BASE_URL/ },
  {
    name: 'Legacy Online WebSocket path',
    regex: /\/ws\/(fps-arena|chains-arena|jafarito-arena|ecosystem|boss-arena)/,
  },
  { name: 'Removed online client symbol', regex: /\b(getWsUrl|OnlineModal)\b/ },
];

function scanBundleDirectory(dir, label) {
  assert(
    fs.existsSync(path.join(dir, 'index.html')),
    `${label}/index.html missing — run npm run build / cap sync first`
  );
  const files = walkFiles(dir).filter((f) => /\.(html|js|mjs|css|json)$/i.test(f));
  assert(files.length > 0, `No built web files found in ${label}/`);
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const rule of FORBIDDEN_BUNDLE_PATTERNS) {
      const m = content.match(rule.regex);
      assert(!m, `Forbidden "${rule.name}" found in ${path.relative(rootDir, file)}: ${m?.[0]}`);
    }
  }
  logOk(`Audited ${files.length} files in ${label}/: zero Firebase/OAuth/Online Play/VITE_API_BASE_URL endpoints.`);
}

function auditWebBundle() {
  scanBundleDirectory(path.join(rootDir, 'dist'), 'dist');

  const androidAssetsDir = path.join(rootDir, 'android/app/src/main/assets/public');
  if (fs.existsSync(androidAssetsDir)) {
    scanBundleDirectory(androidAssetsDir, 'android/app/src/main/assets/public');
  } else {
    logInfo('android/app/src/main/assets/public not present yet; skipping synced Android assets check.');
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
  assert(
    manifest.includes('tools:remove="android:maxSdkVersion"'),
    'AndroidManifest.xml must remove AAR maxSdkVersion caps on location permissions'
  );
  assert(
    manifest.includes('android:usesPermissionFlags="neverForLocation"'),
    'AndroidManifest.xml missing neverForLocation flag for Android 12+/13+ Nearby scanning'
  );
  assert(
    !manifest.includes('auth-callback'),
    'Legacy OAuth auth-callback intent-filter must not remain in AndroidManifest.xml'
  );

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
  assert(
    !pluginJava.includes('STATUS_WIFI_ERROR'),
    'NearbyPlayPlugin.java must not reference non-existent ConnectionsStatusCodes.STATUS_WIFI_ERROR'
  );
  assert(
    !(
      pluginJava.includes('case ConnectionsStatusCodes.MISSING_PERMISSION_ACCESS_WIFI_STATE:') &&
      /\bcase\s+8032\s*:/.test(pluginJava)
    ),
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
    const txt = execFileSync('unzip', ['-p', absApk, entry], {
      encoding: 'utf8',
      maxBuffer: 25 * 1024 * 1024,
    });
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

async function verifyOfflineServerHost() {
  const testPort = 3400 + Math.floor(Math.random() * 500);
  const baseUrl = `http://127.0.0.1:${testPort}`;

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
    assert.equal(health.mode, 'offline-local-nearby');

    const indexRes = await fetch(`${baseUrl}/`);
    assert.equal(indexRes.status, 200);
    const html = await indexRes.text();
    assert(html.includes('<div id="root">') || html.includes('<!doctype html>') || html.includes('<!DOCTYPE html>'), 'Expected built SPA HTML from server.ts');
    logOk(`Offline Express host & built dist/ verified on port ${testPort}.`);
  } catch (err) {
    console.error('Server smoke stderr:\n', stderrBuf);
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
  }
}

async function main() {
  auditWebBundle();
  auditAndroidSources();
  if (apkPath) {
    auditApkArtifact(apkPath);
  }
  await verifyOfflineServerHost();
  logOk('ALL OFFLINE & NEARBY VERIFICATION CHECKS PASSED.');
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
