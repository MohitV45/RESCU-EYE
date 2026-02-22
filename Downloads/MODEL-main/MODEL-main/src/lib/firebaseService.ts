/**
 * Firebase Service
 *
 * - Realtime Database: live fatigue status pushes (every 2s while app is running)
 * - Firestore: permanent emergency event log
 */

import { ref, set, serverTimestamp as rtdbTimestamp } from 'firebase/database';
import {
  collection,
  addDoc,
  serverTimestamp as firestoreTimestamp,
} from 'firebase/firestore';
import { rtdb, firestore } from './firebase';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LiveStatus {
  driverName: string;
  vehiclePlate: string;
  fatigueScore: number;
  state: string; // 'SAFE' | 'CAUTION' | 'WARNING' | 'EMERGENCY'
  location: string;
  lat: number | null;
  lng: number | null;
  lastUpdated: unknown; // server timestamp
}

export interface EmergencyEvent {
  driverName: string;
  vehiclePlate: string;
  fatigueScore: number;
  location: string;
  mapsLink: string;
  nearestHospital: string;
  nearestPolice: string;
  timestamp: unknown; // server timestamp
  alertSent: boolean;
}

// ─── Realtime Database ────────────────────────────────────────────────────────

/**
 * Push live driver status to RTDB.
 * Path: /drivers/{vehiclePlate}/liveStatus
 * Updates every 2 seconds from Index.tsx
 */
export async function pushLiveStatus(status: Omit<LiveStatus, 'lastUpdated'>): Promise<void> {
  try {
    const safeKey = status.vehiclePlate.replace(/[^a-zA-Z0-9_-]/g, '_') || 'UNKNOWN';
    const statusRef = ref(rtdb, `drivers/${safeKey}/liveStatus`);
    await set(statusRef, {
      ...status,
      lastUpdated: rtdbTimestamp(),
    });
  } catch (err) {
    console.error('[Firebase RTDB] Error pushing live status:', err);
  }
}

// ─── Firestore ────────────────────────────────────────────────────────────────

/**
 * Log an emergency event to Firestore.
 * Collection: /emergencyEvents
 * Called once per EMERGENCY trigger.
 */
export async function logEmergencyEvent(
  event: Omit<EmergencyEvent, 'timestamp'>,
): Promise<string | null> {
  try {
    const docRef = await addDoc(collection(firestore, 'emergencyEvents'), {
      ...event,
      timestamp: firestoreTimestamp(),
    });
    console.log('[Firestore] Emergency event logged:', docRef.id);
    return docRef.id;
  } catch (err) {
    console.error('[Firestore] Error logging event:', err);
    return null;
  }
}
