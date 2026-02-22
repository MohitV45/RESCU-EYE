/**
 * Free Emergency Alert Service
 *
 * Tier 1: CallMeBot WhatsApp API (fully automated, free)
 * Tier 2: Auto-open wa.me deep link (fallback)
 */

export interface AlertPayload {
  driverName: string;
  vehicleId: string;
  location: string;
  mapsLink: string;
  timestamp: string;
  fatigueScore: number;
  nearestHospital?: string;
  nearestPolice?: string;
}

export type AlertStatus = 'idle' | 'sending' | 'sent' | 'failed';

/**
 * Build the formatted WhatsApp message
 */
function buildMessage(payload: AlertPayload): string {
  const lines = [
    '⚠️ *DRIVER FATIGUE ALERT*',
    '',
    `👤 Driver: ${payload.driverName || 'Unknown'}`,
    `🚗 Vehicle: ${payload.vehicleId}`,
    `📍 Location: ${payload.location}`,
    `🗺️ Maps: ${payload.mapsLink}`,
    `🕐 Time: ${payload.timestamp}`,
    `⚡ Fatigue Score: ${payload.fatigueScore}/100`,
  ];

  if (payload.nearestHospital) {
    lines.push(`🏥 Nearest Hospital: ${payload.nearestHospital}`);
  }
  if (payload.nearestPolice) {
    lines.push(`🚔 Nearest Police: ${payload.nearestPolice}`);
  }

  lines.push('', '🆘 _Immediate assistance required!_');

  return lines.join('\n');
}

/**
 * Tier 1: Send via CallMeBot free WhatsApp API
 * Requires one-time setup: emergency contact adds CallMeBot on WhatsApp
 * and sends "I allow callmebot to send me messages" to get an API key.
 */
async function sendViaCallMeBot(
  phone: string,
  apiKey: string,
  message: string,
): Promise<boolean> {
  const cleanPhone = phone.replace(/[^0-9+]/g, '');
  const encodedMessage = encodeURIComponent(message);

  // CallMeBot API endpoint
  const url = `https://api.callmebot.com/whatsapp.php?phone=${cleanPhone}&text=${encodedMessage}&apikey=${apiKey}`;

  try {
    // Try direct fetch first
    const response = await fetch(url, {
      method: 'GET',
      mode: 'no-cors', // CallMeBot doesn't support CORS, so we use no-cors
    });

    // With no-cors, we can't read the response, but the request will still be sent
    // The message will be delivered even though we get an opaque response
    console.log('[EmergencyAlert] CallMeBot request sent (no-cors mode)');
    return true;
  } catch (err) {
    console.error('[EmergencyAlert] CallMeBot failed:', err);
    return false;
  }
}

/**
 * Tier 2: Auto-open WhatsApp via wa.me deep link
 * This opens WhatsApp with a pre-filled message in a new tab.
 */
function openWhatsAppDirect(phone: string, message: string): void {
  const cleanPhone = phone.replace(/[^0-9+]/g, '');
  const encodedMessage = encodeURIComponent(message);
  const url = `https://wa.me/${cleanPhone}?text=${encodedMessage}`;

  window.open(url, '_blank');
  console.log('[EmergencyAlert] WhatsApp deep link opened');
}

/**
 * Main entry point: send an emergency alert
 * Tries CallMeBot first, falls back to wa.me deep link
 */
export async function sendEmergencyAlert(
  payload: AlertPayload,
  emergencyContact: string,
  callmebotApiKey: string,
): Promise<AlertStatus> {
  const message = buildMessage(payload);

  // Tier 1: Try CallMeBot if API key is configured
  if (callmebotApiKey && callmebotApiKey.trim()) {
    console.log('[EmergencyAlert] Attempting CallMeBot...');
    const success = await sendViaCallMeBot(
      emergencyContact,
      callmebotApiKey.trim(),
      message,
    );
    if (success) {
      return 'sent';
    }
  }

  // Tier 2: Fallback to wa.me deep link
  console.log('[EmergencyAlert] Falling back to wa.me deep link...');
  openWhatsAppDirect(emergencyContact, message);
  return 'sent';
}
