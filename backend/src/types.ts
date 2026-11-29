export interface PanelType {
    id: number;
    name: string;
    points: number;
}

// Une photo de la galerie (supports mobiles, goodies) : pas de position,
// pas de types, une légende librement modifiable.
export interface GaleriePhoto {
    id: number;
    caption?: string;
    author?: string;
    createdAt: string; // ISO date string
}

export interface LeaderboardEntry {
    username: string;
    // Rang « sportif » : les ex æquo partagent le même rang et le suivant
    // saute d'autant (1, 2, 2, 4).
    rank: number;
    count: number;
    totalPanels: number;
}

export interface Panneau {
    id: number;
    lat: number;
    lng: number;
    imageIds: number[];
    comment?: string;
    author?: string;
    typeIds: number[];
    createdAt: string; // ISO date string
}

// Champs modifiables d'un panneau, tels qu'ils apparaissent dans l'historique.
export type EditableField = 'position' | 'comment' | 'types';

export interface PanneauRevision {
    id: number;
    author?: string;
    createdAt: string; // ISO date string
    // Vide = révision de création (le panneau n'existait pas avant).
    fields: EditableField[];
    // Renseigné quand cette révision est le résultat d'une restauration :
    // id de la révision qui a été remise en place.
    restoredFrom?: number;
}

/**
 * Une contribution de la personne connectée, dans son historique.
 *
 * Le pseudo n'apparaît nulle part ici, ni dans l'adresse de la route : on
 * ne peut consulter que le sien, résolu à partir du jeton d'appareil.
 */
export interface MaPrise {
    // « panneau » : le panneau a été créé avec cette photo.
    // « photo »   : photo ajoutée à un panneau déjà existant, le sien ou non.
    // « objet »   : photo déposée dans la galerie.
    type: 'panneau' | 'photo' | 'objet';
    // images.id pour un panneau ou une photo, galerie.id pour un objet.
    id: number;
    // Absent pour un objet, qui ne vit pas sur la carte.
    panneauId?: number;
    legende?: string;
    createdAt: string; // ISO date string
}
