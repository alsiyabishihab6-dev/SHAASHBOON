import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export interface NearbyCapabilitiesResult {
  available: boolean;
  gmsStatus: number;
  permissionsGranted: boolean;
  missingPermissions?: string[];
  permanentlyDenied?: boolean;
  locationEnabled?: boolean;
  bluetoothEnabled?: boolean;
  wifiEnabled?: boolean;
  sdkInt: number;
  isAdvertising: boolean;
  isDiscovering: boolean;
  connectedCount: number;
}

export interface NearbyEndpointFoundEvent {
  endpointId: string;
  endpointName: string;
  serviceId: string;
}

export interface NearbyConnectionInitiatedEvent {
  endpointId: string;
  endpointName: string;
  authenticationDigits: string;
  isIncomingConnection: boolean;
}

export interface NearbyConnectionResultEvent {
  endpointId: string;
  success: boolean;
  statusCode: number;
}

export interface NearbyPayloadEvent {
  endpointId: string;
  data: string;
}

export interface NearbyPlayPluginInterface {
  getCapabilitiesAndPermissions(): Promise<NearbyCapabilitiesResult>;
  requestNearbyPermissions(): Promise<NearbyCapabilitiesResult>;
  openAppSettings(): Promise<void>;
  openLocationSettings(): Promise<void>;
  startAdvertising(options: { endpointName: string }): Promise<NearbyCapabilitiesResult>;
  startDiscovery(): Promise<NearbyCapabilitiesResult>;
  requestConnection(options: { endpointId: string; endpointName: string }): Promise<void>;
  acceptConnection(options: { endpointId: string }): Promise<void>;
  rejectConnection(options: { endpointId: string }): Promise<void>;
  sendPayload(options: { data: string; endpointId?: string }): Promise<void>;
  disconnectFromEndpoint(options: { endpointId: string }): Promise<void>;
  stopAll(): Promise<NearbyCapabilitiesResult>;
  addListener(
    eventName: 'endpointFound',
    listenerFunc: (event: NearbyEndpointFoundEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'endpointLost',
    listenerFunc: (event: { endpointId: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'connectionInitiated',
    listenerFunc: (event: NearbyConnectionInitiatedEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'connectionResult',
    listenerFunc: (event: NearbyConnectionResultEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'disconnected',
    listenerFunc: (event: { endpointId: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'payloadReceived',
    listenerFunc: (event: NearbyPayloadEvent) => void
  ): Promise<PluginListenerHandle>;
}

const NativeNearbyPlay = registerPlugin<NearbyPlayPluginInterface>('NearbyPlay');

export function isNativeAndroidNearbySupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getNearbyCapabilities(): Promise<NearbyCapabilitiesResult> {
  if (!isNativeAndroidNearbySupported()) {
    return {
      available: false,
      gmsStatus: -1,
      permissionsGranted: false,
      missingPermissions: [],
      permanentlyDenied: false,
      locationEnabled: true,
      bluetoothEnabled: true,
      wifiEnabled: true,
      sdkInt: 0,
      isAdvertising: false,
      isDiscovering: false,
      connectedCount: 0,
    };
  }
  return NativeNearbyPlay.getCapabilitiesAndPermissions();
}

export async function requestNativeNearbyPermissions(): Promise<NearbyCapabilitiesResult> {
  if (!isNativeAndroidNearbySupported()) {
    throw new Error('اللعب القريب عبر البلوتوث متاح فقط على تطبيق Android المثبّت (APK).');
  }
  return NativeNearbyPlay.requestNearbyPermissions();
}

export async function openNativeAppSettings(): Promise<void> {
  if (!isNativeAndroidNearbySupported()) return;
  await NativeNearbyPlay.openAppSettings();
}

export async function openNativeLocationSettings(): Promise<void> {
  if (!isNativeAndroidNearbySupported()) return;
  await NativeNearbyPlay.openLocationSettings();
}

export function getNearbyPlugin(): NearbyPlayPluginInterface | null {
  if (!isNativeAndroidNearbySupported()) return null;
  return NativeNearbyPlay;
}
