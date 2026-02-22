import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import StatusHeader from '@/components/StatusHeader';
import CameraFeed from '@/components/CameraFeed';
import HudGauge from '@/components/HudGauge';
import MetricsPanel from '@/components/MetricsPanel';
import EmergencyOverlay from '@/components/EmergencyOverlay';
import SetupModal from '@/components/SetupModal';
import { useDriverMonitoring } from '@/hooks/useDriverMonitoring';
import { useSerialPort } from '@/hooks/useSerialPort';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useNearbyServices } from '@/hooks/useNearbyServices';
import { sendEmergencyAlert } from '@/lib/emergencyAlert';
import type { AlertStatus } from '@/lib/emergencyAlert';
import { sendTelegramAlert } from '@/lib/telegramAlert';
import { pushLiveStatus, logEmergencyEvent } from '@/lib/firebaseService';
import { getDefaultConfig, isConfigured } from '@/lib/types';
import type { DriverConfig } from '@/lib/types';

export default function Index() {
  const [config, setConfig] = useState<DriverConfig>(getDefaultConfig());
  const [showSetup, setShowSetup] = useState(!isConfigured());
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { state, metrics, processLandmarks, resetState } = useDriverMonitoring();
  const serial = useSerialPort();
  const { geo } = useGeolocation();
  const { services: nearbyServices } = useNearbyServices(geo?.lat, geo?.lng);
  const prevStateRef = useRef(state);
  const alertSentRef = useRef(false);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const [alertStatus, setAlertStatus] = useState<AlertStatus>('idle');

  // Network awareness
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // Serial commands on state change
  useEffect(() => {
    if (state !== prevStateRef.current) {
      if (state === 'WARNING') serial.send('W');
      if (state === 'EMERGENCY') serial.send('E');
      prevStateRef.current = state;
    }
  }, [state, serial]);

  // Push live fatigue status to Firebase Realtime Database every 2 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      pushLiveStatus({
        driverName: config.driverName,
        vehiclePlate: config.vehiclePlate,
        fatigueScore: metrics.fatigueScore,
        state,
        location: geo?.address || 'Unknown',
        lat: geo?.lat ?? null,
        lng: geo?.lng ?? null,
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [config, metrics.fatigueScore, state, geo]);

  // Auto-send emergency alert when fatigue reaches 100
  useEffect(() => {
    if (state === 'EMERGENCY' && !alertSentRef.current) {
      alertSentRef.current = true;
      setAlertStatus('sending');

      const nearestHospital = nearbyServices.find(s => s.type === 'hospital');
      const nearestPolice = nearbyServices.find(s => s.type === 'police');

      // Firestore: log permanent emergency event
      logEmergencyEvent({
        driverName: config.driverName,
        vehiclePlate: config.vehiclePlate,
        fatigueScore: metrics.fatigueScore,
        location: geo?.address || 'Unknown',
        mapsLink: geo?.mapsLink || 'N/A',
        nearestHospital: nearestHospital
          ? `${nearestHospital.name} (${nearestHospital.phone || 'No phone'})`
          : 'None found',
        nearestPolice: nearestPolice
          ? `${nearestPolice.name} (${nearestPolice.phone || 'No phone'})`
          : 'None found',
        alertSent: true,
      });

      sendEmergencyAlert(
        {
          driverName: config.driverName,
          vehicleId: config.vehiclePlate,
          location: geo?.address || 'Unknown',
          mapsLink: geo?.mapsLink || 'N/A',
          timestamp: new Date().toLocaleString(),
          fatigueScore: metrics.fatigueScore,
          nearestHospital: nearestHospital
            ? `${nearestHospital.name} (${nearestHospital.phone || 'No phone'})`
            : undefined,
          nearestPolice: nearestPolice
            ? `${nearestPolice.name} (${nearestPolice.phone || 'No phone'})`
            : undefined,
        },
        config.emergencyContact,
        config.callmebotApiKey,
      ).catch(() => { /* handled below */ });

      // Telegram alert with photo capture
      if (config.telegramBotToken && config.telegramChatId) {
        sendTelegramAlert(
          config.telegramBotToken,
          config.telegramChatId,
          {
            driverName: config.driverName,
            vehicleId: config.vehiclePlate,
            location: geo?.address || 'Unknown',
            mapsLink: geo?.mapsLink || 'N/A',
            timestamp: new Date().toLocaleString(),
            fatigueScore: metrics.fatigueScore,
            nearestHospital: nearestHospital
              ? `${nearestHospital.name} (${nearestHospital.phone || 'No phone'})`
              : undefined,
            nearestPolice: nearestPolice
              ? `${nearestPolice.name} (${nearestPolice.phone || 'No phone'})`
              : undefined,
          },
          videoElementRef.current,
        ).then(status => {
          setAlertStatus(status);
        }).catch(() => {
          setAlertStatus('failed');
        });
      } else {
        setAlertStatus('sent');
      }
    }
  }, [state, config, geo, metrics.fatigueScore, nearbyServices]);

  // Listen for hardware reset
  useEffect(() => {
    serial.setOnReset(resetState);
  }, [serial, resetState]);

  // Audio alarm for warning/emergency
  useEffect(() => {
    if (state === 'WARNING' || state === 'EMERGENCY') {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = state === 'EMERGENCY' ? 880 : 660;
      osc.type = 'square';
      gain.gain.value = 0.1;
      osc.start();
      const timeout = setTimeout(() => { osc.stop(); ctx.close(); }, 500);
      return () => { clearTimeout(timeout); try { osc.stop(); ctx.close(); } catch { /* ignore */ } };
    }
  }, [state]);

  // Voice announcement on EMERGENCY
  useEffect(() => {
    if (state === 'EMERGENCY') {
      const address = geo?.address || 'current location';
      const alertText = `Emergency mode detected. Driver is incapacitated at ${address}. Calling one zero eight for assistance.`;
      const utterance = new SpeechSynthesisUtterance(alertText);
      utterance.rate = 0.9;
      utterance.pitch = 1.2;
      utterance.volume = 1.0;
      window.speechSynthesis.cancel(); // clear any queued speech
      window.speechSynthesis.speak(utterance);
    } else {
      window.speechSynthesis.cancel();
    }
  }, [state, geo?.address]);

  const handleReset = useCallback(() => {
    resetState();
    alertSentRef.current = false;
    setAlertStatus('idle');
    window.speechSynthesis.cancel();
  }, [resetState]);

  const nearestHospital = nearbyServices.find(s => s.type === 'hospital');
  const nearestPolice = nearbyServices.find(s => s.type === 'police');

  const sosPayload = `EMERGENCY: Driver Unresponsive. Vehicle: ${config.vehiclePlate}. Location: ${geo?.address || 'Unknown'}. View on Maps: ${geo?.mapsLink || 'N/A'}.${nearestHospital ? ` Nearest Hospital: ${nearestHospital.name} (${nearestHospital.phone || 'No phone'})` : ''}${nearestPolice ? ` Nearest Police: ${nearestPolice.name} (${nearestPolice.phone || 'No phone'})` : ''}`;
  const whatsappLink = `https://wa.me/${config.emergencyContact.replace(/[^0-9+]/g, '')}?text=${encodeURIComponent(sosPayload)}`;

  const gaugeColor = metrics.fatigueScore > 70 ? 'red' as const : metrics.fatigueScore > 40 ? 'amber' as const : 'green' as const;
  const eyeColor = metrics.eyeClosureProbability > 70 ? 'red' as const : metrics.eyeClosureProbability > 40 ? 'amber' as const : 'green' as const;

  return (
    <div className="min-h-screen bg-background bg-grid">
      <SetupModal
        open={showSetup}
        onComplete={(c) => { setConfig(c); setShowSetup(false); }}
      />

      <EmergencyOverlay
        state={state}
        onReset={handleReset}
        sosPayload={sosPayload}
        whatsappLink={whatsappLink}
        isOnline={isOnline}
        nearbyServices={nearbyServices}
        alertStatus={alertStatus}
      />

      <div className="max-w-7xl mx-auto p-3 space-y-3">
        <StatusHeader
          config={config}
          state={state}
          isOnline={isOnline}
          serialConnected={serial.isConnected}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Left: Camera */}
          <div className="lg:col-span-2 space-y-3">
            <CameraFeed onLandmarks={processLandmarks} onVideoRef={(v) => { videoElementRef.current = v; }} />

            {/* Gauges row */}
            <div className="glass-panel p-4">
              <div className="flex items-center justify-around">
                <HudGauge
                  value={metrics.fatigueScore}
                  max={100}
                  label="Fatigue Score"
                  color={gaugeColor}
                />
                <HudGauge
                  value={metrics.eyeClosureProbability}
                  max={100}
                  label="Eye Closure Prob."
                  color={eyeColor}
                />
              </div>
            </div>
          </div>

          {/* Right: Metrics */}
          <div className="space-y-3">
            <MetricsPanel
              metrics={metrics}
              state={state}
              config={config}
              address={geo?.address || ''}
              onReset={handleReset}
              nearbyServices={nearbyServices}
            />

            {/* Serial connection */}
            <div className="glass-panel p-4 space-y-3">
              <span className="hud-label">Hardware Interface</span>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground">
                  Serial @ 115200 baud
                </span>
                <motion.button
                  onClick={serial.isConnected ? serial.disconnect : serial.connect}
                  className={`px-4 py-1.5 rounded text-xs font-orbitron font-bold tracking-wider border ${
                    serial.isConnected
                      ? 'border-neon text-neon'
                      : 'border-muted-foreground text-muted-foreground'
                  }`}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {serial.isConnected ? 'CONNECTED' : 'CONNECT'}
                </motion.button>
              </div>
              {serial.lastReceived && (
                <div className="font-mono text-[10px] text-muted-foreground">
                  Last RX: <span className="neon-text">{serial.lastReceived}</span>
                </div>
              )}
            </div>

            {/* Settings button */}
            <motion.button
              onClick={() => setShowSetup(true)}
              className="w-full py-2 rounded-lg glass-panel font-orbitron text-xs tracking-wider text-muted-foreground hover:text-foreground transition-colors"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              ⚙ RECONFIGURE
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}
