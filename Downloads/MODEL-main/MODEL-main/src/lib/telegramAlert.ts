/**
 * Telegram Bot Alert Service
 *
 * Sends a photo + formatted caption to a Telegram chat
 * when fatigue_score reaches 100.
 *
 * 100% free — uses Telegram Bot API directly from the browser.
 */

export interface TelegramPayload {
  driverName: string;
  vehicleId: string;
  location: string;
  mapsLink: string;
  timestamp: string;
  fatigueScore: number;
  nearestHospital?: string;
  nearestPolice?: string;
}

/**
 * Build the Telegram caption with markdown formatting
 */
function buildCaption(payload: TelegramPayload): string {
  const lines = [
    '⚠️ *DRIVER FATIGUE ALERT*',
    '',
    `👤 *Driver:* ${payload.driverName || 'Unknown'}`,
    `🚗 *Vehicle:* ${payload.vehicleId}`,
    `📍 *Location:* ${payload.location}`,
    `🗺️ [Open in Maps](${payload.mapsLink})`,
    `🕐 *Time:* ${payload.timestamp}`,
    `⚡ *Fatigue Score:* ${payload.fatigueScore}/100`,
  ];

  if (payload.nearestHospital) {
    lines.push(`🏥 *Nearest Hospital:* ${payload.nearestHospital}`);
  }
  if (payload.nearestPolice) {
    lines.push(`🚔 *Nearest Police:* ${payload.nearestPolice}`);
  }

  lines.push('', '🆘 _Immediate assistance required!_');

  return lines.join('\n');
}

/**
 * Capture a frame from a video element and return it as a Blob
 */
export function captureVideoFrame(video: HTMLVideoElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/jpeg', 0.85);
    } catch (err) {
      console.error('[TelegramAlert] Failed to capture frame:', err);
      resolve(null);
    }
  });
}

/**
 * Send a photo with caption to Telegram via Bot API
 */
async function sendPhotoToTelegram(
  botToken: string,
  chatId: string,
  photo: Blob,
  caption: string,
): Promise<boolean> {
  const url = `https://api.telegram.org/bot${botToken}/sendPhoto`;

  const formData = new FormData();
  formData.append('chat_id', chatId);
  formData.append('photo', photo, 'emergency_snapshot.jpg');
  formData.append('caption', caption);
  formData.append('parse_mode', 'Markdown');

  try {
    const response = await fetch(url, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (data.ok) {
      console.log('[TelegramAlert] Photo sent successfully!');
      return true;
    } else {
      console.error('[TelegramAlert] API error:', data.description);
      return false;
    }
  } catch (err) {
    console.error('[TelegramAlert] Network error:', err);
    return false;
  }
}

/**
 * Send a text-only message to Telegram (fallback if no photo)
 */
async function sendTextToTelegram(
  botToken: string,
  chatId: string,
  text: string,
): Promise<boolean> {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: 'Markdown',
      }),
    });

    const data = await response.json();

    if (data.ok) {
      console.log('[TelegramAlert] Text message sent successfully!');
      return true;
    } else {
      console.error('[TelegramAlert] API error:', data.description);
      return false;
    }
  } catch (err) {
    console.error('[TelegramAlert] Network error:', err);
    return false;
  }
}

/**
 * Main entry: send emergency alert to Telegram with photo
 * Falls back to text-only if photo capture fails.
 */
export async function sendTelegramAlert(
  botToken: string,
  chatId: string,
  payload: TelegramPayload,
  videoElement: HTMLVideoElement | null,
): Promise<'sent' | 'failed'> {
  const caption = buildCaption(payload);

  // Try to capture a snapshot
  let photo: Blob | null = null;
  if (videoElement) {
    photo = await captureVideoFrame(videoElement);
  }

  // Send with photo or text-only fallback
  let success = false;
  if (photo) {
    success = await sendPhotoToTelegram(botToken, chatId, photo, caption);
  }

  if (!success) {
    // Fallback to text-only
    success = await sendTextToTelegram(botToken, chatId, caption);
  }

  return success ? 'sent' : 'failed';
}
