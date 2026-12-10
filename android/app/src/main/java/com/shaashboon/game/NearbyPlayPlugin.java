package com.shaashboon.game;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.provider.Settings;
import android.text.TextUtils;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.AdvertisingOptions;
import com.google.android.gms.nearby.connection.ConnectionInfo;
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback;
import com.google.android.gms.nearby.connection.ConnectionResolution;
import com.google.android.gms.nearby.connection.ConnectionsClient;
import com.google.android.gms.nearby.connection.ConnectionsStatusCodes;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@CapacitorPlugin(
    name = "NearbyPlay",
    permissions = {
        @Permission(
            alias = "nearbyBluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_ADVERTISE,
                Manifest.permission.BLUETOOTH_CONNECT
            }
        ),
        @Permission(
            alias = "nearbyLocation",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        ),
        @Permission(
            alias = "nearbyWifi",
            strings = {
                Manifest.permission.NEARBY_WIFI_DEVICES
            }
        )
    }
)
public class NearbyPlayPlugin extends Plugin {
    private static final String SERVICE_ID = "com.shaashboon.game.NEARBY";
    private static final Strategy STRATEGY = Strategy.P2P_STAR;
    private static final String PREFS_NAME = "shaashboon_nearby_prefs";
    private static final String PREF_ASKED_PERMISSIONS = "asked_nearby_permissions";

    private final Set<String> connectedEndpoints = Collections.synchronizedSet(new HashSet<>());
    private volatile boolean isAdvertising = false;
    private volatile boolean isDiscovering = false;

    private ConnectionsClient getClient() {
        return Nearby.getConnectionsClient(getActivity());
    }

    private boolean isGranted(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    private List<String> getMissingPermissionsList() {
        List<String> missing = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (!isGranted(Manifest.permission.BLUETOOTH_SCAN)) {
                missing.add(Manifest.permission.BLUETOOTH_SCAN);
            }
            if (!isGranted(Manifest.permission.BLUETOOTH_ADVERTISE)) {
                missing.add(Manifest.permission.BLUETOOTH_ADVERTISE);
            }
            if (!isGranted(Manifest.permission.BLUETOOTH_CONNECT)) {
                missing.add(Manifest.permission.BLUETOOTH_CONNECT);
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (!isGranted(Manifest.permission.NEARBY_WIFI_DEVICES)) {
                missing.add(Manifest.permission.NEARBY_WIFI_DEVICES);
            }
            // Google Play Services Nearby still validates ACCESS_COARSE_LOCATION on several OEM builds (code 8034).
            if (!isGranted(Manifest.permission.ACCESS_COARSE_LOCATION) && !isGranted(Manifest.permission.ACCESS_FINE_LOCATION)) {
                missing.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            }
        } else {
            if (!isGranted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                missing.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            }
            if (!isGranted(Manifest.permission.ACCESS_FINE_LOCATION)) {
                missing.add(Manifest.permission.ACCESS_FINE_LOCATION);
            }
        }
        return missing;
    }

    private List<String> getMissingAliasesForSdk() {
        Set<String> aliases = new LinkedHashSet<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (!isGranted(Manifest.permission.BLUETOOTH_SCAN)
                || !isGranted(Manifest.permission.BLUETOOTH_ADVERTISE)
                || !isGranted(Manifest.permission.BLUETOOTH_CONNECT)) {
                aliases.add("nearbyBluetooth");
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (!isGranted(Manifest.permission.NEARBY_WIFI_DEVICES)) {
                aliases.add("nearbyWifi");
            }
            if (!isGranted(Manifest.permission.ACCESS_COARSE_LOCATION)
                && !isGranted(Manifest.permission.ACCESS_FINE_LOCATION)) {
                aliases.add("nearbyLocation");
            }
        } else {
            if (!isGranted(Manifest.permission.ACCESS_COARSE_LOCATION)
                || !isGranted(Manifest.permission.ACCESS_FINE_LOCATION)) {
                aliases.add("nearbyLocation");
            }
        }
        return new ArrayList<>(aliases);
    }

    private boolean hasAllRuntimePermissions() {
        return getMissingPermissionsList().isEmpty();
    }

    private boolean hasPermanentlyDeniedPermission() {
        if (getActivity() == null) return false;
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(PREF_ASKED_PERMISSIONS, false)) {
            return false;
        }
        for (String perm : getMissingPermissionsList()) {
            if (!ActivityCompat.shouldShowRequestPermissionRationale(getActivity(), perm)) {
                return true;
            }
        }
        return false;
    }

    private boolean isSystemLocationEnabled() {
        try {
            LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
            return lm != null && LocationManagerCompat.isLocationEnabled(lm);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isBluetoothEnabled() {
        try {
            BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter adapter = bm != null ? bm.getAdapter() : null;
            if (adapter == null) return false;
            return adapter.isEnabled();
        } catch (SecurityException e) {
            // If BLUETOOTH_CONNECT wasn't granted on some OEMs, treat as unknown/false until permission granted
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isWifiEnabled() {
        try {
            WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            return wm == null || wm.isWifiEnabled();
        } catch (Exception e) {
            return true;
        }
    }

    private JSObject buildStatusResult() {
        JSObject ret = new JSObject();
        int gmsStatus = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(getContext());
        List<String> missing = getMissingPermissionsList();
        JSArray missingArr = new JSArray();
        for (String perm : missing) {
            missingArr.put(perm);
        }
        ret.put("available", gmsStatus == ConnectionResult.SUCCESS);
        ret.put("gmsStatus", gmsStatus);
        ret.put("permissionsGranted", missing.isEmpty());
        ret.put("missingPermissions", missingArr);
        ret.put("permanentlyDenied", hasPermanentlyDeniedPermission());
        ret.put("locationEnabled", isSystemLocationEnabled());
        ret.put("bluetoothEnabled", isBluetoothEnabled());
        ret.put("wifiEnabled", isWifiEnabled());
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        ret.put("isAdvertising", isAdvertising);
        ret.put("isDiscovering", isDiscovering);
        ret.put("connectedCount", connectedEndpoints.size());
        return ret;
    }

    private String checkHardwareAndPermissionPreconditions() {
        int gmsStatus = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(getContext());
        if (gmsStatus != ConnectionResult.SUCCESS) {
            return "خدمات Google Play Services غير متوفرة أو تحتاج تحديثاً (رمز " + gmsStatus + ").";
        }
        if (!hasAllRuntimePermissions()) {
            return "أذونات البلوتوث والموقع والأجهزة القريبة مطلوبة أولاً (" + TextUtils.join(", ", getMissingPermissionsList()) + ").";
        }
        if (!isSystemLocationEnabled()) {
            return "خدمة الموقع (Location / GPS) مغلقة على الهاتف — فعّل الموقع من الإعدادات السريعة لتشغيل اللعب القريب (كود 8034).";
        }
        if (!isBluetoothEnabled()) {
            return "البلوتوث مغلق على الهاتف — فعّل البلوتوث ثم أعد المحاولة.";
        }
        return null;
    }

    private String formatNearbyFailureMessage(String prefix, Exception e) {
        if (e instanceof ApiException) {
            int code = ((ApiException) e).getStatusCode();
            switch (code) {
                case ConnectionsStatusCodes.MISSING_PERMISSION_ACCESS_COARSE_LOCATION:
                    return prefix + ": يلزم تفعيل إذن الموقع التقريبي/الدقيق للتطبيق وتشغيل الموقع (GPS) على الهاتف (MISSING_PERMISSION_ACCESS_COARSE_LOCATION:8034).";
                case ConnectionsStatusCodes.MISSING_PERMISSION_ACCESS_FINE_LOCATION:
                    return prefix + ": يلزم منح إذن الموقع الدقيق (Precise Location) وتشغيل الموقع على الهاتف (8036).";
                case ConnectionsStatusCodes.MISSING_PERMISSION_ACCESS_WIFI_STATE:
                case ConnectionsStatusCodes.MISSING_PERMISSION_CHANGE_WIFI_STATE:
                case 8040:
                    return prefix + ": يلزم إذن الأجهزة القريبة والواي فاي (NEARBY_WIFI_DEVICES / Wi-Fi) (" + code + ").";
                case 8029:
                case ConnectionsStatusCodes.MISSING_PERMISSION_BLUETOOTH:
                case ConnectionsStatusCodes.MISSING_PERMISSION_BLUETOOTH_ADMIN:
                case 8037:
                case 8038:
                case 8039:
                    return prefix + ": يلزم منح أذونات البلوتوث القريبة (BLUETOOTH_SCAN / ADVERTISE / CONNECT) (" + code + ").";
                case ConnectionsStatusCodes.STATUS_RADIO_ERROR:
                    return prefix + ": تعذر استخدام البلوتوث أو Wi-Fi للربط القريب — تأكد من تشغيل البلوتوث والواي فاي والموقع على الجهاز (" + code + ").";
                default:
                    return prefix + " (كود " + code + " - " + ConnectionsStatusCodes.getStatusCodeString(code) + "): " + e.getMessage();
            }
        }
        return prefix + ": " + (e.getMessage() != null ? e.getMessage() : "خطأ غير متوقع");
    }

    @PluginMethod
    public void getCapabilitiesAndPermissions(PluginCall call) {
        call.resolve(buildStatusResult());
    }

    @PluginMethod
    public void requestNearbyPermissions(PluginCall call) {
        List<String> aliases = getMissingAliasesForSdk();
        if (aliases.isEmpty()) {
            call.resolve(buildStatusResult());
            return;
        }
        getContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_ASKED_PERMISSIONS, true)
            .apply();
        requestPermissionForAliases(aliases.toArray(new String[0]), call, "onNearbyPermissionsResult");
    }

    @PermissionCallback
    private void onNearbyPermissionsResult(PluginCall call) {
        call.resolve(buildStatusResult());
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("تعذر فتح إعدادات التطبيق: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("تعذر فتح إعدادات الموقع: " + e.getMessage());
        }
    }

    private final PayloadCallback payloadCallback = new PayloadCallback() {
        @Override
        public void onPayloadReceived(@NonNull String endpointId, @NonNull Payload payload) {
            if (payload.getType() == Payload.Type.BYTES && payload.asBytes() != null) {
                String text = new String(payload.asBytes(), StandardCharsets.UTF_8);
                JSObject ev = new JSObject();
                ev.put("endpointId", endpointId);
                ev.put("data", text);
                notifyListeners("payloadReceived", ev);
            }
        }

        @Override
        public void onPayloadTransferUpdate(@NonNull String endpointId, @NonNull PayloadTransferUpdate update) {
            // Byte payloads arrive atomically in onPayloadReceived
        }
    };

    private final ConnectionLifecycleCallback connectionLifecycleCallback = new ConnectionLifecycleCallback() {
        @Override
        public void onConnectionInitiated(@NonNull String endpointId, @NonNull ConnectionInfo connectionInfo) {
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            ev.put("endpointName", connectionInfo.getEndpointName());
            ev.put("authenticationDigits", connectionInfo.getAuthenticationDigits());
            ev.put("isIncomingConnection", connectionInfo.isIncomingConnection());
            notifyListeners("connectionInitiated", ev);
        }

        @Override
        public void onConnectionResult(@NonNull String endpointId, @NonNull ConnectionResolution result) {
            int statusCode = result.getStatus().getStatusCode();
            boolean success = statusCode == ConnectionsStatusCodes.STATUS_OK;
            if (success) {
                connectedEndpoints.add(endpointId);
            } else {
                connectedEndpoints.remove(endpointId);
            }
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            ev.put("success", success);
            ev.put("statusCode", statusCode);
            notifyListeners("connectionResult", ev);
        }

        @Override
        public void onDisconnected(@NonNull String endpointId) {
            connectedEndpoints.remove(endpointId);
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            notifyListeners("disconnected", ev);
        }
    };

    private final EndpointDiscoveryCallback endpointDiscoveryCallback = new EndpointDiscoveryCallback() {
        @Override
        public void onEndpointFound(@NonNull String endpointId, @NonNull DiscoveredEndpointInfo info) {
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            ev.put("endpointName", info.getEndpointName());
            ev.put("serviceId", info.getServiceId());
            notifyListeners("endpointFound", ev);
        }

        @Override
        public void onEndpointLost(@NonNull String endpointId) {
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            notifyListeners("endpointLost", ev);
        }
    };

    @PluginMethod
    public void startAdvertising(PluginCall call) {
        String preErr = checkHardwareAndPermissionPreconditions();
        if (preErr != null) {
            call.reject(preErr);
            return;
        }
        String endpointName = call.getString("endpointName", "SHAASHBOON_HOST");
        AdvertisingOptions options = new AdvertisingOptions.Builder().setStrategy(STRATEGY).build();
        try {
            getClient().stopAdvertising();
        } catch (Exception ignored) {
        }
        getClient()
            .startAdvertising(endpointName, SERVICE_ID, connectionLifecycleCallback, options)
            .addOnSuccessListener(unused -> {
                isAdvertising = true;
                call.resolve(buildStatusResult());
            })
            .addOnFailureListener(e -> {
                if (e instanceof ApiException
                    && ((ApiException) e).getStatusCode() == ConnectionsStatusCodes.STATUS_ALREADY_ADVERTISING) {
                    isAdvertising = true;
                    call.resolve(buildStatusResult());
                    return;
                }
                isAdvertising = false;
                call.reject(formatNearbyFailureMessage("تعذر بدء بث الغرفة القريبة", e));
            });
    }

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        String preErr = checkHardwareAndPermissionPreconditions();
        if (preErr != null) {
            call.reject(preErr);
            return;
        }
        DiscoveryOptions options = new DiscoveryOptions.Builder().setStrategy(STRATEGY).build();
        try {
            getClient().stopDiscovery();
        } catch (Exception ignored) {
        }
        getClient()
            .startDiscovery(SERVICE_ID, endpointDiscoveryCallback, options)
            .addOnSuccessListener(unused -> {
                isDiscovering = true;
                call.resolve(buildStatusResult());
            })
            .addOnFailureListener(e -> {
                if (e instanceof ApiException
                    && ((ApiException) e).getStatusCode() == ConnectionsStatusCodes.STATUS_ALREADY_DISCOVERING) {
                    isDiscovering = true;
                    call.resolve(buildStatusResult());
                    return;
                }
                isDiscovering = false;
                call.reject(formatNearbyFailureMessage("تعذر البحث عن أجهزة قريبة", e));
            });
    }

    @PluginMethod
    public void requestConnection(PluginCall call) {
        String preErr = checkHardwareAndPermissionPreconditions();
        if (preErr != null) {
            call.reject(preErr);
            return;
        }
        String endpointId = call.getString("endpointId");
        String localName = call.getString("endpointName", "SHAASHBOON_PLAYER");
        if (endpointId == null || endpointId.isEmpty()) {
            call.reject("معرّف الجهاز مطلوب.");
            return;
        }
        getClient()
            .requestConnection(localName, endpointId, connectionLifecycleCallback)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject(formatNearbyFailureMessage("فشل طلب الاتصال بالجهاز القريب", e)));
    }

    @PluginMethod
    public void acceptConnection(PluginCall call) {
        String endpointId = call.getString("endpointId");
        if (endpointId == null || endpointId.isEmpty()) {
            call.reject("معرّف الجهاز مطلوب.");
            return;
        }
        getClient()
            .acceptConnection(endpointId, payloadCallback)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject(formatNearbyFailureMessage("فشل قبول الاتصال", e)));
    }

    @PluginMethod
    public void rejectConnection(PluginCall call) {
        String endpointId = call.getString("endpointId");
        if (endpointId == null || endpointId.isEmpty()) {
            call.resolve();
            return;
        }
        getClient()
            .rejectConnection(endpointId)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.resolve());
    }

    @PluginMethod
    public void sendPayload(PluginCall call) {
        String data = call.getString("data");
        String targetEndpointId = call.getString("endpointId");
        if (data == null) {
            call.reject("لا توجد بيانات للإرسال.");
            return;
        }
        byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
        Payload payload = Payload.fromBytes(bytes);
        if (targetEndpointId != null && !targetEndpointId.isEmpty()) {
            getClient()
                .sendPayload(targetEndpointId, payload)
                .addOnSuccessListener(unused -> call.resolve())
                .addOnFailureListener(e -> call.reject("فشل إرسال البيانات: " + e.getMessage()));
            return;
        }
        List<String> targets;
        synchronized (connectedEndpoints) {
            targets = new ArrayList<>(connectedEndpoints);
        }
        if (targets.isEmpty()) {
            call.resolve();
            return;
        }
        getClient()
            .sendPayload(targets, payload)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject("فشل البث للأجهزة المتصلة: " + e.getMessage()));
    }

    @PluginMethod
    public void disconnectFromEndpoint(PluginCall call) {
        String endpointId = call.getString("endpointId");
        if (endpointId != null && !endpointId.isEmpty()) {
            connectedEndpoints.remove(endpointId);
            getClient().disconnectFromEndpoint(endpointId);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopAll(PluginCall call) {
        isAdvertising = false;
        isDiscovering = false;
        connectedEndpoints.clear();
        try {
            ConnectionsClient client = getClient();
            client.stopAdvertising();
            client.stopDiscovery();
            client.stopAllEndpoints();
        } catch (Exception ignored) {
        }
        call.resolve(buildStatusResult());
    }
}
