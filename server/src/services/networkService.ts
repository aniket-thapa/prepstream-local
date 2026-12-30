import os from 'node:os';
import QRCode from 'qrcode';
import { PORT } from '../config/env.js';

export interface LanShareInfo {
  port: number;
  lanUrl: string | null;
  localUrl: string;
  qrDataUrl: string | null;
}

const qrCache = new Map<string, string>();

function isPrivateIPv4(address: string): boolean {
  return (
    address.startsWith('192.168.') ||
    address.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(address)
  );
}

function interfaceScore(name: string): number {
  if (/^(docker|veth|br-|virbr|vmnet|utun|tun|tap|tailscale)/i.test(name)) {
    return -2;
  }
  if (/^(wl|wlan|wifi|wi-fi)/i.test(name)) {
    return 2;
  }
  if (/^(en|eth)/i.test(name)) {
    return 1;
  }
  return 0;
}

/**
 * Detects the primary non-internal IPv4 address for LAN sharing.
 * Prefers private Wi-Fi/Ethernet addresses and deprioritizes virtual adapters.
 */
export function detectLanAddress(): string | null {
  const interfaces = os.networkInterfaces();
  const candidates: Array<{ address: string; score: number }> = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    for (const info of entries ?? []) {
      if (info.family !== 'IPv4' || info.internal) {
        continue;
      }
      if (info.address.startsWith('169.254.')) {
        continue;
      }
      let score = interfaceScore(name);
      if (isPrivateIPv4(info.address)) {
        score += 4;
      } else {
        score += 1;
      }
      if (info.address.startsWith('192.168.')) {
        score += 2;
      } else if (info.address.startsWith('10.')) {
        score += 1;
      }
      candidates.push({ address: info.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? null;
}

export function detectLanUrl(port: number = PORT): string | null {
  const address = detectLanAddress();
  return address ? `http://${address}:${port}` : null;
}

export async function generateQrDataUrl(url: string): Promise<string> {
  const cached = qrCache.get(url);
  if (cached) {
    return cached;
  }

  const dataUrl = await QRCode.toDataURL(url, {
    type: 'image/png',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
    color: {
      dark: '#0B0D10',
      light: '#F3F4F6',
    },
  });
  qrCache.set(url, dataUrl);
  return dataUrl;
}

export async function getLanShareInfo(port: number = PORT): Promise<LanShareInfo> {
  const lanUrl = detectLanUrl(port);
  const localUrl = `http://localhost:${port}`;
  let qrDataUrl: string | null = null;

  if (lanUrl) {
    try {
      qrDataUrl = await generateQrDataUrl(lanUrl);
    } catch (error) {
      console.warn(
        '[network] Unable to generate LAN QR code:',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  return {
    port,
    lanUrl,
    localUrl,
    qrDataUrl,
  };
}
