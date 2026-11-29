import type { PhotoSize } from './imageUtils';
const MAX_COMMENT_LENGTH = 500;
const MAX_AUTHOR_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254; // limite RFC 5321 pour une adresse email
// Volontairement simple : on ne cherche pas à valider finement le format,
// juste à écarter les entrées absurdes. La vraie validation, c'est le clic
// sur le lien envoyé par email.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseCoordinate(value: unknown, min: number, max: number): number | null {
    const num = typeof value === 'string' || typeof value === 'number' ? Number(value) : NaN;
    if (!Number.isFinite(num) || num < min || num > max) {
        return null;
    }
    return num;
}

export function parseLatLng(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
    const parsedLat = parseCoordinate(lat, -90, 90);
    const parsedLng = parseCoordinate(lng, -180, 180);
    if (parsedLat === null || parsedLng === null) {
        return null;
    }
    return { lat: parsedLat, lng: parsedLng };
}

export function sanitizeComment(comment: unknown): string | null {
    if (typeof comment !== 'string') return null;
    const trimmed = comment.trim().slice(0, MAX_COMMENT_LENGTH);
    return trimmed.length > 0 ? trimmed : null;
}

export function sanitizeAuthor(author: unknown): string | undefined {
    if (typeof author !== 'string') return undefined;
    const trimmed = author.trim().slice(0, MAX_AUTHOR_LENGTH);
    return trimmed.length > 0 ? trimmed : undefined;
}

export function sanitizeEmail(email: unknown): string | null {
    if (typeof email !== 'string') return null;
    const trimmed = email.trim().toLowerCase();
    if (trimmed.length === 0 || trimmed.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(trimmed)) {
        return null;
    }
    return trimmed;
}

// Code de vérification reçu par email : 6 chiffres. Les espaces et tirets
// d'un copier-coller (« 482 913 ») sont tolérés.
export function parseVerificationCode(code: unknown): string | null {
    if (typeof code !== 'string') return null;
    const digits = code.replace(/[\s-]/g, '');
    return /^\d{6}$/.test(digits) ? digits : null;
}

// Identifiant de ressource passé dans l'URL (:id) : entier strictement positif.
export function parseId(value: unknown): number | null {
    const num = typeof value === 'string' || typeof value === 'number' ? Number(value) : NaN;
    return Number.isInteger(num) && num > 0 ? num : null;
}

export function parseTypeIds(typeId: unknown): number[] | null {
    const raw = Array.isArray(typeId) ? typeId : [typeId ?? 1];
    const parsed: number[] = [];
    for (const value of raw) {
        const num = Number(value);
        if (!Number.isInteger(num) || num <= 0) {
            return null;
        }
        parsed.push(num);
    }
    return parsed.length > 0 ? parsed : null;
}

/**
 * La taille de photo demandée en query string. Toute valeur inconnue (ou
 * absente) donne la vignette : c'est la plus légère, donc le pire cas est
 * une image trop petite, jamais un original de plusieurs Mo servi par erreur.
 */
export function parsePhotoSize(value: unknown): PhotoSize {
    if (value === 'original') return 'original';
    if (value === 'medium') return 'medium';
    return 'small';
}
