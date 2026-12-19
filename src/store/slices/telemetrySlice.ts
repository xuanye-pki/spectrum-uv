import { createDefaultRealTimeTelemetry, getWorkbenchServices } from '@/services';
import type { TelemetrySlice, WorkbenchSliceCreator } from '../types';

let activeTelemetryCleanup: Array<() => void> = [];

function clearTelemetrySubscriptions(): void {
  activeTelemetryCleanup.forEach((unsub) => unsub());
  activeTelemetryCleanup = [];
}

export const createTelemetrySlice: WorkbenchSliceCreator<TelemetrySlice> = (set) => ({
  telemetryConnectionState: 'disconnected',
  instrumentTelemetry: createDefaultRealTimeTelemetry(),
  peltierTelemetry: null,
  accessoryTelemetry: {},

  connectInstrumentTelemetry: async (instrumentId = 'local-lambda-365-plus') => {
    const telemetry = getWorkbenchServices().telemetry;
    clearTelemetrySubscriptions();
    activeTelemetryCleanup = [
      telemetry.onConnectionStateChange((telemetryConnectionState) =>
        set({ telemetryConnectionState })
      ),
      telemetry.onRealTimeDisplay((instrumentTelemetry) => set({ instrumentTelemetry })),
      telemetry.onPeltierDisplay((peltierTelemetry) => set({ peltierTelemetry })),
      telemetry.onAccessoryStatus((accessoryTelemetry) => set({ accessoryTelemetry })),
    ];
    await telemetry.connect(instrumentId);
    set({
      telemetryConnectionState: telemetry.getConnectionState(),
      instrumentTelemetry: telemetry.getLatestRealTime(),
      peltierTelemetry: telemetry.getLatestPeltier(),
      accessoryTelemetry: telemetry.getLatestAccessories(),
    });
  },

  disconnectInstrumentTelemetry: async () => {
    const telemetry = getWorkbenchServices().telemetry;
    await telemetry.disconnect();
    clearTelemetrySubscriptions();
    set({ telemetryConnectionState: telemetry.getConnectionState() });
  },

  applyRealTimeTelemetry: (snapshot) => set({ instrumentTelemetry: snapshot }),
  applyPeltierTelemetry: (snapshot) => set({ peltierTelemetry: snapshot }),
});
