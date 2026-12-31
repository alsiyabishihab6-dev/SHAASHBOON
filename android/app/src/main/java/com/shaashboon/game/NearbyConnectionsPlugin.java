package com.shaashboon.game;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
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
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@CapacitorPlugin(
    name = "NearbyConnections",
    permissions = {
        @Permission(strings = { Manifest.permission.ACCESS_COARSE_LOCATION }, alias = "coarseLocation"),
        @Permission(strings = { Manifest.permission.ACCESS_FINE_LOCATION }, alias = "fineLocation"),
        @Permission(strings = { Manifest.permission.BLUETOOTH_SCAN }, alias = "bluetoothScan"),
        @Permission(strings = { Manifest.permission.BLUETOOTH_ADVERTISE }, alias = "bluetoothAdvertise"),
        @Permission(strings = { Manifest.permission.BLUETOOTH_CONNECT }, alias = "bluetoothConnect"),
        @Permission(strings = { Manifest.permission.NEARBY_WIFI_DEVICES }, alias = "nearbyWifi")
    }
)
public class NearbyConnectionsPlugin extends Plugin {
    private static final String SERVICE_ID = "com.shaashboon.game.NEARBY_V1";
    private static final Strategy STRATEGY = Strategy.P2P_STAR;

    private ConnectionsClient connectionsClient;
    private final Set<String> connectedEndpoints = ConcurrentHashMap.newKeySet();
    private final Map<String, String> endpointNames = new ConcurrentHashMap<>();
    private String localUsername = "Player";
    private boolean isHosting = false;

    @Override
    public void load() {
        connectionsClient = Nearby.getConnectionsClient(getActivity());
    }

    private String[] getRequiredPermissionAliases() {
        List<String> aliases = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            aliases.add("bluetoothScan");
            aliases.add("bluetoothAdvertise");
            aliases.add("bluetoothConnect");
            aliases.add("nearbyWifi");
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            aliases.add("bluetoothScan");
            aliases.add("bluetoothAdvertise");
            aliases.add("bluetoothConnect");
            aliases.add("fineLocation");
        } else {
            aliases.add("fineLocation");
            aliases.add("coarseLocation");
        }
        return aliases.toArray(new String[0]);
    }

    private boolean hasAllRequiredPermissions() {
        List<String> perms = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            perms.add(Manifest.permission.BLUETOOTH_SCAN);
            perms.add(Manifest.permission.BLUETOOTH_ADVERTISE);
            perms.add(Manifest.permission.BLUETOOTH_CONNECT);
            perms.add(Manifest.permission.NEARBY_WIFI_DEVICES);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            perms.add(Manifest.permission.BLUETOOTH_SCAN);
            perms.add(Manifest.permission.BLUETOOTH_ADVERTISE);
            perms.add(Manifest.permission.BLUETOOTH_CONNECT);
            perms.add(Manifest.permission.ACCESS_FINE_LOCATION);
        } else {
            perms.add(Manifest.permission.ACCESS_FINE_LOCATION);
            perms.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }

        for (String perm : perms) {
            if (ContextCompat.checkSelfPermission(getContext(), perm) != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return true;
    }

    @PluginMethod
    public void checkPermissions(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", hasAllRequiredPermissions());
        call.resolve(res);
    }

    @PluginMethod
    public void requestBluetoothPermissions(PluginCall call) {
        if (hasAllRequiredPermissions()) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAliases(getRequiredPermissionAliases(), call, "onBluetoothPermResult");
    }

    @PermissionCallback
    private void onBluetoothPermResult(PluginCall call) {
        if (call == null) return;
        JSObject res = new JSObject();
        res.put("granted", hasAllRequiredPermissions());
        call.resolve(res);
    }

    @PluginMethod
    public void startHostRoom(PluginCall call) {
        if (!hasAllRequiredPermissions()) {
            requestPermissionForAliases(getRequiredPermissionAliases(), call, "onHostPermResult");
            return;
        }
        doStartHostRoom(call);
    }

    @PermissionCallback
    private void onHostPermResult(PluginCall call) {
        if (call == null) return;
        if (!hasAllRequiredPermissions()) {
            call.reject("يجب منح أذونات البلوتوث والأجهزة القريبة لإنشاء غرفة بلوتوث.");
            return;
        }
        doStartHostRoom(call);
    }

    private void doStartHostRoom(PluginCall call) {
        String game = call.getString("game", "shaashboon_25d");
        String roomCode = call.getString("roomCode", "BT101");
        String username = call.getString("username", "Host");
        localUsername = username != null ? username : "Host";

        stopAllInternal();
        isHosting = true;

        String advertisedName = "SHAASH|" + game + "|" + roomCode + "|" + localUsername;
        AdvertisingOptions advertisingOptions = new AdvertisingOptions.Builder()
            .setStrategy(STRATEGY)
            .build();

        connectionsClient
            .startAdvertising(advertisedName, SERVICE_ID, connectionLifecycleCallback, advertisingOptions)
            .addOnSuccessListener(unused -> {
                emitStatus("advertising", roomCode);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("roomCode", roomCode);
                call.resolve(ret);
            })
            .addOnFailureListener(e -> {
                isHosting = false;
                call.reject("تعذر تشغيل بث البلوتوث (تأكد من تفعيل البلوتوث والموقع): " + e.getMessage());
            });
    }

    @PluginMethod
    public void startJoinScan(PluginCall call) {
        if (!hasAllRequiredPermissions()) {
            requestPermissionForAliases(getRequiredPermissionAliases(), call, "onScanPermResult");
            return;
        }
        doStartJoinScan(call);
    }

    @PermissionCallback
    private void onScanPermResult(PluginCall call) {
        if (call == null) return;
        if (!hasAllRequiredPermissions()) {
            call.reject("يجب منح أذونات البلوتوث والأجهزة القريبة للبحث عن الغرف.");
            return;
        }
        doStartJoinScan(call);
    }

    private void doStartJoinScan(PluginCall call) {
        String username = call.getString("username", "Guest");
        localUsername = username != null ? username : "Guest";

        stopAllInternal();
        isHosting = false;

        DiscoveryOptions discoveryOptions = new DiscoveryOptions.Builder()
            .setStrategy(STRATEGY)
            .build();

        connectionsClient
            .startDiscovery(SERVICE_ID, endpointDiscoveryCallback, discoveryOptions)
            .addOnSuccessListener(unused -> {
                emitStatus("discovering", "");
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            })
            .addOnFailureListener(e -> {
                call.reject("تعذر البحث عبر البلوتوث (تأكد من تفعيل البلوتوث والموقع): " + e.getMessage());
            });
    }

    @PluginMethod
    public void connectToHost(PluginCall call) {
        String endpointId = call.getString("endpointId");
        String username = call.getString("username", localUsername);
        if (endpointId == null || endpointId.isEmpty()) {
            call.reject("معرف المضيف غير صالح.");
            return;
        }
        localUsername = username != null ? username : localUsername;
        connectionsClient.stopDiscovery();
        connectionsClient
            .requestConnection(localUsername, endpointId, connectionLifecycleCallback)
            .addOnSuccessListener(unused -> {
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            })
            .addOnFailureListener(e -> call.reject("تعذر الاتصال بالمضيف عبر البلوتوث: " + e.getMessage()));
    }

    @PluginMethod
    public void sendMessage(PluginCall call) {
        String data = call.getString("data");
        String targetEndpointId = call.getString("targetEndpointId");
        if (data == null) {
            call.reject("الرسالة فارغة.");
            return;
        }
        Payload payload = Payload.fromBytes(data.getBytes(StandardCharsets.UTF_8));
        if (targetEndpointId != null && !targetEndpointId.isEmpty()) {
            connectionsClient.sendPayload(targetEndpointId, payload);
        } else if (!connectedEndpoints.isEmpty()) {
            connectionsClient.sendPayload(new ArrayList<>(connectedEndpoints), payload);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("sentTo", connectedEndpoints.size());
        call.resolve(ret);
    }

    @PluginMethod
    public void leaveRoom(PluginCall call) {
        stopAllInternal();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private void stopAllInternal() {
        isHosting = false;
        if (connectionsClient != null) {
            connectionsClient.stopAdvertising();
            connectionsClient.stopDiscovery();
            connectionsClient.stopAllEndpoints();
        }
        connectedEndpoints.clear();
        endpointNames.clear();
    }

    private void emitStatus(String status, String detail) {
        JSObject ev = new JSObject();
        ev.put("status", status);
        ev.put("detail", detail);
        ev.put("isHost", isHosting);
        notifyListeners("statusChanged", ev);
    }

    private final EndpointDiscoveryCallback endpointDiscoveryCallback = new EndpointDiscoveryCallback() {
        @Override
        public void onEndpointFound(@NonNull String endpointId, @NonNull DiscoveredEndpointInfo info) {
            String rawName = info.getEndpointName();
            endpointNames.put(endpointId, rawName);
            String[] parts = rawName.split("\\|", 4);
            if (parts.length == 4 && "SHAASH".equals(parts[0])) {
                JSObject ev = new JSObject();
                ev.put("endpointId", endpointId);
                ev.put("endpointName", rawName);
                ev.put("game", parts[1]);
                ev.put("roomCode", parts[2]);
                ev.put("hostName", parts[3]);
                notifyListeners("roomDiscovered", ev);
            }
        }

        @Override
        public void onEndpointLost(@NonNull String endpointId) {
            endpointNames.remove(endpointId);
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            notifyListeners("roomLost", ev);
        }
    };

    private final ConnectionLifecycleCallback connectionLifecycleCallback = new ConnectionLifecycleCallback() {
        @Override
        public void onConnectionInitiated(@NonNull String endpointId, @NonNull ConnectionInfo info) {
            endpointNames.put(endpointId, info.getEndpointName());
            connectionsClient.acceptConnection(endpointId, payloadCallback);
        }

        @Override
        public void onConnectionResult(@NonNull String endpointId, @NonNull ConnectionResolution result) {
            int code = result.getStatus().getStatusCode();
            if (code == ConnectionsStatusCodes.STATUS_OK) {
                connectedEndpoints.add(endpointId);
                JSObject ev = new JSObject();
                ev.put("endpointId", endpointId);
                ev.put("endpointName", endpointNames.getOrDefault(endpointId, "Peer"));
                ev.put("isHost", isHosting);
                notifyListeners("peerConnected", ev);
            } else {
                JSObject ev = new JSObject();
                ev.put("endpointId", endpointId);
                ev.put("statusCode", code);
                notifyListeners("connectionFailed", ev);
            }
        }

        @Override
        public void onDisconnected(@NonNull String endpointId) {
            connectedEndpoints.remove(endpointId);
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            notifyListeners("peerDisconnected", ev);
        }
    };

    private final PayloadCallback payloadCallback = new PayloadCallback() {
        @Override
        public void onPayloadReceived(@NonNull String endpointId, @NonNull Payload payload) {
            if (payload.getType() == Payload.Type.BYTES && payload.asBytes() != null) {
                String json = new String(payload.asBytes(), StandardCharsets.UTF_8);
                JSObject ev = new JSObject();
                ev.put("endpointId", endpointId);
                ev.put("data", json);
                notifyListeners("messageReceived", ev);
            }
        }

        @Override
        public void onPayloadTransferUpdate(@NonNull String endpointId, @NonNull PayloadTransferUpdate update) {
            // No-op for small JSON BYTES payloads
        }
    };
}
