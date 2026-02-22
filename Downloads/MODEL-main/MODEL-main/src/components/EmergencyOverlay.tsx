import { motion, AnimatePresence } from 'framer-motion';
import type { DriverState } from '@/lib/types';
import type { NearbyService } from '@/hooks/useNearbyServices';
import type { AlertStatus } from '@/lib/emergencyAlert';

interface EmergencyOverlayProps {
  state: DriverState;
  onReset: () => void;
  sosPayload: string;
  whatsappLink: string;
  isOnline: boolean;
  nearbyServices: NearbyService[];
  alertStatus: AlertStatus;
}

export default function EmergencyOverlay({ 
  state, 
  onReset, 
  sosPayload, 
  whatsappLink, 
  isOnline,
  nearbyServices,
  alertStatus 
}: EmergencyOverlayProps) {
  if (state !== 'EMERGENCY') return null;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {/* Pulsing red background */}
        <motion.div
          className="absolute inset-0"
          style={{ backgroundColor: 'hsl(346, 100%, 50%)' }}
          animate={{ opacity: [0.15, 0.35, 0.15] }}
          transition={{ duration: 1, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Content */}
        <div className="relative z-10 mx-4 max-w-lg w-full glass-panel p-8 crimson-border border-2 text-center space-y-6">
          <motion.div
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ duration: 0.8, repeat: Infinity }}
          >
            <h1 className="font-orbitron text-4xl font-black crimson-text tracking-wider">
              ⚠ CRITICAL SOS ⚠
            </h1>
          </motion.div>

          <p className="font-rajdhani text-lg text-destructive-foreground opacity-90">
            DRIVER UNRESPONSIVE — Emergency protocols activated
          </p>

          {/* SOS Payload */}
          <div className="glass-panel p-4 text-left space-y-2 border border-destructive/30">
            <span className="hud-label crimson-text">SOS PAYLOAD</span>
            <p className="font-mono text-sm text-destructive-foreground/80 break-all leading-relaxed">
              {sosPayload}
            </p>
          </div>

          {/* Alert Status Badge */}
          <div className={`flex items-center justify-center gap-2 py-2 px-4 rounded-lg font-orbitron text-xs font-bold tracking-wider ${
            alertStatus === 'sent' ? 'bg-green-500/20 text-green-400 border border-green-500/40' :
            alertStatus === 'sending' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
            alertStatus === 'failed' ? 'bg-red-500/20 text-red-400 border border-red-500/40' :
            'bg-muted/20 text-muted-foreground border border-muted'
          }`}>
            {alertStatus === 'sent' && '✅ WHATSAPP ALERT SENT'}
            {alertStatus === 'sending' && '⏳ SENDING ALERT...'}
            {alertStatus === 'failed' && '❌ ALERT FAILED — USE MANUAL BUTTON'}
            {alertStatus === 'idle' && '⏸ ALERT STANDBY'}
          </div>

          {/* Nearby Services */}
          <div className="grid grid-cols-2 gap-3 text-left">
            {nearbyServices.filter(s => s.type === 'hospital').slice(0, 1).map(s => (
              <div key={s.id} className="glass-panel p-3 border border-primary/20">
                <span className="hud-label text-primary">NEAREST HOSPITAL</span>
                <p className="font-mono text-xs font-bold truncate">{s.name}</p>
                {s.phone && <p className="font-mono text-[10px] opacity-70">{s.phone}</p>}
              </div>
            ))}
            {nearbyServices.filter(s => s.type === 'police').slice(0, 1).map(s => (
              <div key={s.id} className="glass-panel p-3 border border-blue-500/20">
                <span className="hud-label text-blue-400">NEAREST POLICE</span>
                <p className="font-mono text-xs font-bold truncate">{s.name}</p>
                {s.phone && <p className="font-mono text-[10px] opacity-70">{s.phone}</p>}
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-3">
            {isOnline ? (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-6 rounded-lg font-orbitron text-sm font-bold tracking-wider text-primary-foreground"
                style={{ backgroundColor: '#25D366' }}
              >
                📱 SEND VIA WHATSAPP
              </a>
            ) : (
              <button
                onClick={() => navigator.clipboard.writeText(sosPayload)}
                className="w-full py-3 px-6 rounded-lg font-orbitron text-sm font-bold tracking-wider bg-amber text-primary-foreground"
              >
                📋 COPY SOS — MANUAL SMS TRIGGER
              </button>
            )}

            <motion.button
              onClick={onReset}
              className="w-full py-3 px-6 rounded-lg font-orbitron text-sm font-bold tracking-wider border-2 border-neon text-neon"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              ✓ DRIVER RESPONSIVE — RESET
            </motion.button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
