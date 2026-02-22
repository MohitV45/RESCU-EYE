export type DriverState = 'SAFE' | 'YAWN' | 'CAUTION' | 'WARNING' | 'EMERGENCY';

export interface DriverConfig {
  driverName: string;
  vehiclePlate: string;
  emergencyContact: string;
  hospitalPhone: string;
  callmebotApiKey: string;
  telegramBotToken: string;
  telegramChatId: string;
}

export interface DriverMetrics {
  ear: number;
  mar: number;
  faceDetected: boolean;
  fatigueScore: number;
  eyeClosureProbability: number;
}

export function getDefaultConfig(): DriverConfig {
  const stored = localStorage.getItem('rescu-eye-config');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // ignore
    }
  }
  return { driverName: '', vehiclePlate: '', emergencyContact: '', hospitalPhone: '', callmebotApiKey: '', telegramBotToken: '', telegramChatId: '' };
}

export function saveConfig(config: DriverConfig) {
  localStorage.setItem('rescu-eye-config', JSON.stringify(config));
}

export function isConfigured(): boolean {
  const config = getDefaultConfig();
  return !!(config.vehiclePlate && config.emergencyContact);
}
