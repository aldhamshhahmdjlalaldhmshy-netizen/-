import { GeoCoordinates } from '../types/attendance';
import { calculateDistanceMeters } from '../utils/attendanceLogic';

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

function randomChallenge(): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(32);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  return bytes;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(padLen);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function registerWebAuthnPasskey(
  userId: string,
  userEmail: string,
  userName: string
): Promise<{ ok: boolean; credentialId?: string; error?: string }> {
  if (!isWebAuthnSupported()) {
    return { ok: false, error: 'متصفحك لا يدعم واجهة WebAuthn للبصمة.' };
  }

  try {
    const encoder = new TextEncoder();
    const userIdBytes = encoder.encode(userId);
    const userIdBuffer = new ArrayBuffer(userIdBytes.length);
    new Uint8Array(userIdBuffer).set(userIdBytes);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: randomChallenge(),
        rp: {
          name: 'نظام بصمة للحضور والانصراف',
        },
        user: {
          id: new Uint8Array(userIdBuffer),
          name: userEmail,
          displayName: userName,
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 30000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'لم يتم إكمال تسجيل البصمة الحيوية.' };
    }

    return {
      ok: true,
      credentialId: bufferToBase64Url(credential.rawId),
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'NotAllowedError'
        ? 'تم إلغاء عملية التحقق البيومتري أو لم تتوفر بصمة جهاز مفعّلة.'
        : 'تعذر تفعيل بصمة الجهاز في بيئة العرض الحالية، سيتم استخدام الماسح التفاعلي.';
    return { ok: false, error: message };
  }
}

export async function verifyWebAuthnPasskey(
  credentialId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isWebAuthnSupported()) {
    return { ok: false, error: 'واجهة WebAuthn غير متوفرة.' };
  }

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomChallenge(),
        allowCredentials: [
          {
            id: base64UrlToBuffer(credentialId),
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 30000,
      },
    });

    return { ok: Boolean(assertion) };
  } catch {
    return { ok: false, error: 'تعذر التحقق عبر بصمة الجهاز.' };
  }
}

export async function captureGeolocation(workplace: {
  latitude: number;
  longitude: number;
  allowedRadiusMeters: number;
}): Promise<{ ok: boolean; coords?: GeoCoordinates; error?: string }> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return {
      ok: false,
      error: 'المتصفح لا يدعم خدمة تحديد الموقع الجغرافي (GPS).',
    };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const distanceMeters = calculateDistanceMeters(
          lat,
          lng,
          workplace.latitude,
          workplace.longitude
        );
        resolve({
          ok: true,
          coords: {
            latitude: lat,
            longitude: lng,
            accuracy: Math.round(position.coords.accuracy),
            distanceMeters,
            withinFence: distanceMeters <= workplace.allowedRadiusMeters,
            source: 'gps',
          },
        });
      },
      (err) => {
        let errorMsg = 'تعذر الحصول على الموقع الجغرافي الحالي.';
        if (err.code === err.PERMISSION_DENIED) {
          errorMsg = 'تم رفض إذن الوصول إلى الموقع الجغرافي (GPS) من المتصفح.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          errorMsg = 'إشارة الموقع الجغرافي غير متاحة حالياً.';
        } else if (err.code === err.TIMEOUT) {
          errorMsg = 'انتهت مهلة تحديد الموقع الجغرافي.';
        }
        resolve({ ok: false, error: errorMsg });
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000,
      }
    );
  });
}
