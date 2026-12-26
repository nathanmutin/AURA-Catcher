import type { GaleriePhoto, LeaderboardEntry, MaPrise, Panneau, PanelType, PanneauRevision, Rewind } from '@shared/types';
import { get, post, postJson, patchJson } from './apiClient.ts';

const BASE_URL = import.meta.env.VITE_API_URL || '';

export const fetchPanneaux = async (): Promise<Panneau[]> => {
    return get<Panneau[]>('/api/panneaux');
};

/**
 * Les trois tailles servies : la vignette pour les grilles, l'intermédiaire
 * pour le plein écran, l'original pour qui veut vraiment le fichier. Un
 * booléen ne suffisait plus à partir de trois.
 */
export type PhotoSize = 'small' | 'medium' | 'original';

export const photoUrl = (imageId: number, size: PhotoSize = 'small'): string => {
    const params = new URLSearchParams({ size });

    return `${BASE_URL}/api/photo/${imageId}?${params.toString()}`;
};

export const createPanneau = async (formData: FormData): Promise<Panneau> => {
    return post<Panneau>('/api/panneaux', formData);
};

// Modifie un panneau existant : seuls les champs fournis sont touchés.
export interface PanneauUpdate {
    lat?: number;
    lng?: number;
    comment?: string;
    typeId?: number[];
    author?: string;
}

export const updatePanneau = async (panneauId: number, update: PanneauUpdate): Promise<Panneau> => {
    return patchJson<Panneau>(`/api/panneaux/${panneauId}`, update);
};

// Historique public d'un panneau (qui, quand, quels champs).
export const fetchPanneauHistory = async (panneauId: number): Promise<PanneauRevision[]> => {
    return get<PanneauRevision[]>(`/api/panneaux/${panneauId}/history`);
};

// Restaure une révision antérieure. Réservé aux admins (403 sinon).
export const restorePanneauRevision = async (panneauId: number, revisionId: number): Promise<Panneau> => {
    return postJson<Panneau>(`/api/panneaux/${panneauId}/restore`, { revisionId });
};

export const fetchGlobalStats = async (): Promise<{ totalPanels: number; totalContributors: number }> => {
    return get<{ totalPanels: number; totalContributors: number }>('/api/stats/global');
};

export const fetchLeaderboard = async (): Promise<LeaderboardEntry[]> => {
    return get<LeaderboardEntry[]>('/api/stats/leaderboard');
};

// La galerie : photos d'objets sans position (trains, cars, goodies).
export const fetchGaleriePhotos = async (): Promise<GaleriePhoto[]> => {
    return get<GaleriePhoto[]>('/api/galerie');
};

export const createGaleriePhoto = async (formData: FormData): Promise<GaleriePhoto> => {
    return post<GaleriePhoto>('/api/galerie', formData);
};

export const updateGalerieCaption = async (photoId: number, caption: string, author?: string): Promise<GaleriePhoto> => {
    return patchJson<GaleriePhoto>(`/api/galerie/${photoId}`, { caption, author });
};

export const galeriePhotoUrl = (photoId: number, size: PhotoSize = 'small'): string => {
    const params = new URLSearchParams({ size });

    return `${BASE_URL}/api/galerie/${photoId}/photo?${params.toString()}`;
};

export const fetchTypes = async (): Promise<PanelType[]> => {
    return get<PanelType[]>('/api/types');
};

export const uploadPhotoToPanel = async (panneauId: number, formData: FormData): Promise<{ success: boolean; imageId: number; message: string }> => {
    return post<{ success: boolean; imageId: number; message: string }>(`/api/panneaux/${panneauId}/photos`, formData);
};

// Demande la protection d'un pseudo : envoie un code à 6 chiffres par email.
export const requestPseudoVerification = async (username: string, email: string): Promise<void> => {
    await postJson<{ success: boolean }>('/api/auth/request-verification', { username, email });
};

// Saisie du code reçu par email : vérifie cet appareil pour le pseudo demandé.
export const verifyPseudoCode = async (code: string): Promise<{ username: string }> => {
    return postJson<{ username: string }>('/api/auth/verify-code', { code });
};

export interface Identity {
    username: string | null;
    isAdmin: boolean;
    // Code demandé depuis ce navigateur et pas encore saisi.
    pendingVerification: { username: string; email: string } | null;
}

// Indique si cet appareil est vérifié, pour quel pseudo (null sinon), si ce
// compte est administrateur, et si un code attend d'être saisi.
export const fetchVerifiedIdentity = async (): Promise<Identity> => {
    return get<Identity>('/api/auth/me');
};

// Déconnecte l'appareil courant (invalide le token, efface le cookie).
export const logoutDevice = async (): Promise<void> => {
    await post<{ success: boolean }>('/api/auth/logout');
};

// Renomme le pseudo protégé de l'appareil courant.
export const renamePseudo = async (username: string): Promise<{ username: string }> => {
    return postJson<{ username: string }>('/api/auth/rename', { username });
};

/**
 * L'historique de la personne connectée. Renvoie 401 si l'appareil n'a pas
 * de pseudo vérifié — on ne peut demander que le sien.
 */
export const fetchMesPrises = async (): Promise<MaPrise[]> => {
    return get<MaPrise[]>('/api/mes-prises');
};

/**
 * Le bilan annuel de la personne connectée. Renvoie 401 si l'appareil n'a
 * pas de pseudo vérifié — comme pour l'historique, on ne peut demander que
 * le sien.
 */
export const fetchRewind = async (annee: number): Promise<Rewind> => {
    return get<Rewind>(`/api/rewind/${annee}`);
};

// L'adresse de la fiche de partage. Elle exige le même cookie que le bilan :
// elle ne s'ouvre donc que depuis un appareil vérifié, et ne peut pas être
// collée telle quelle dans une conversation — c'est l'image qu'on partage,
// pas le lien.
export const rewindFicheUrl = (annee: number): string => `${BASE_URL}/api/rewind/${annee}/fiche.jpg`;
