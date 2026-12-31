import { Capacitor, registerPlugin } from '@capacitor/core';

export interface BluetoothDiscoveredRoom {
  endpointId: string;
  endpointName: string;
  game: string;
  roomCode: string;
  hostName: string;
}

export interface NearbyPluginListenerHandle {
  remove: () => Promise<void>;
}

export interface NearbyConnectionsPluginInterface {
  checkPermissions(): Promise<{ granted: boolean }>;
  requestBluetoothPermissions(): Promise<{ granted: boolean }>;
  startHostRoom(options: {
    game: string;
    roomCode: string;
    username: string;
  }): Promise<{ ok: boolean; roomCode: string }>;
  startJoinScan(options: {
    game: string;
    username: string;
  }): Promise<{ ok: boolean }>;
  connectToHost(options: {
    endpointId: string;
    username: string;
  }): Promise<{ ok: boolean }>;
  sendMessage(options: {
    data: string;
    targetEndpointId?: string;
  }): Promise<{ ok: boolean; sentTo: number }>;
  leaveRoom(): Promise<{ ok: boolean }>;
  addListener(
    eventName: 'roomDiscovered',
    cb: (data: BluetoothDiscoveredRoom) => void
  ): Promise<NearbyPluginListenerHandle>;
  addListener(
    eventName: 'roomLost',
    cb: (data: { endpointId: string }) => void
  ): Promise<NearbyPluginListenerHandle>;
  addListener(
    eventName: 'peerConnected',
    cb: (data: { endpointId: string; endpointName: string; isHost: boolean }) => void
  ): Promise<NearbyPluginListenerHandle>;
  addListener(
    eventName: 'peerDisconnected',
    cb: (data: { endpointId: string }) => void
  ): Promise<NearbyPluginListenerHandle>;
  addListener(
    eventName: 'connectionFailed',
    cb: (data: { endpointId: string; statusCode: number }) => void
  ): Promise<NearbyPluginListenerHandle>;
  addListener(
    eventName: 'messageReceived',
    cb: (data: { endpointId: string; data: string }) => void
  ): Promise<NearbyPluginListenerHandle>;
  addListener(
    eventName: 'statusChanged',
    cb: (data: { status: string; detail: string; isHost: boolean }) => void
  ): Promise<NearbyPluginListenerHandle>;
}

export const NearbyConnections = registerPlugin<NearbyConnectionsPluginInterface>(
  'NearbyConnections'
);

export function isNativeAndroidBluetoothAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
