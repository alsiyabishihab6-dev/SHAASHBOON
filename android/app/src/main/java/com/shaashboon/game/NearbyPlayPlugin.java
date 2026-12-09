package com.shaashboon.game;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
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

    private final Set<String> connectedEndpoints = Collections.synchronizedSet(new HashSet<>());
    private volatile boolean isAdvertising = false;
    private volatile boolean isDiscovering = false;

    private ConnectionsClient getClient() {
        return Nearby.getConnectionsClient(getActivity());
    }

    private List<String> getRequiredAliasesForSdk() {
        List<String> aliases = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            aliases.add("nearbyBluetooth");
        }
        aliases.add("nearbyLocation");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            aliases.add("nearbyWifi");
        }
        return aliases;
    }

    private boolean hasAllRuntimePermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_SCAN) != PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_ADVERTISE) != PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.NEARBY_WIFI_DEVICES) != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return true;
    }

    private JSObject buildStatusResult() {
        JSObject ret = new JSObject();
        int gmsStatus = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(getContext());
        ret.put("available", gmsStatus == ConnectionResult.SUCCESS);
        ret.put("gmsStatus", gmsStatus);
        ret.put("permissionsGranted", hasAllRuntimePermissions());
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        ret.put("isAdvertising", isAdvertising);
        ret.put("isDiscovering", isDiscovering);
        ret.put("connectedCount", connectedEndpoints.size());
        return ret;
    }

    @PluginMethod
    public void getCapabilitiesAndPermissions(PluginCall call) {
        call.resolve(buildStatusResult());
    }

    @PluginMethod
    public void requestNearbyPermissions(PluginCall call) {
        if (hasAllRuntimePermissions()) {
            call.resolve(buildStatusResult());
            return;
        }
        List<String> aliases = getRequiredAliasesForSdk();
        requestPermissionForAliases(aliases.toArray(new String[0]), call, "onNearbyPermissionsResult");
    }

    @PermissionCallback
    private void onNearbyPermissionsResult(PluginCall call) {
        JSObject ret = buildStatusResult();
        boolean granted = hasAllRuntimePermissions();
        ret.put("permissionsGranted", granted);
        call.resolve(ret);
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
        if (!hasAllRuntimePermissions()) {
            call.reject("أذونات البلوتوث والأجهزة القريبة مطلوبة أولاً.");
            return;
        }
        String endpointName = call.getString("endpointName", "SHAASHBOON_HOST");
        AdvertisingOptions options = new AdvertisingOptions.Builder().setStrategy(STRATEGY).build();
        getClient()
            .startAdvertising(endpointName, SERVICE_ID, connectionLifecycleCallback, options)
            .addOnSuccessListener(unused -> {
                isAdvertising = true;
                call.resolve(buildStatusResult());
            })
            .addOnFailureListener(e -> {
                isAdvertising = false;
                call.reject("تعذر بدء بث الغرفة القريبة: " + e.getMessage());
            });
    }

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        if (!hasAllRuntimePermissions()) {
            call.reject("أذونات البلوتوث والأجهزة القريبة مطلوبة أولاً.");
            return;
        }
        DiscoveryOptions options = new DiscoveryOptions.Builder().setStrategy(STRATEGY).build();
        getClient()
            .startDiscovery(SERVICE_ID, endpointDiscoveryCallback, options)
            .addOnSuccessListener(unused -> {
                isDiscovering = true;
                call.resolve(buildStatusResult());
            })
            .addOnFailureListener(e -> {
                isDiscovering = false;
                call.reject("تعذر البحث عن أجهزة قريبة: " + e.getMessage());
            });
    }

    @PluginMethod
    public void requestConnection(PluginCall call) {
        String endpointId = call.getString("endpointId");
        String localName = call.getString("endpointName", "SHAASHBOON_PLAYER");
        if (endpointId == null || endpointId.isEmpty()) {
            call.reject("معرّف الجهاز مطلوب.");
            return;
        }
        getClient()
            .requestConnection(localName, endpointId, connectionLifecycleCallback)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject("فشل طلب الاتصال بالجهاز القريب: " + e.getMessage()));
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
            .addOnFailureListener(e -> call.reject("فشل قبول الاتصال: " + e.getMessage()));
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
