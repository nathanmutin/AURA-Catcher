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

/**
 * Le bilan d'une année de chasse, tel que la page /rewind l'affiche.
 *
 * Comme pour MaPrise, aucun pseudo ne circule dans l'adresse : le bilan est
 * celui de la personne connectée, résolu à partir du jeton d'appareil. Le
 * `username` est renvoyé dans le corps uniquement pour l'écrire sur la
 * fiche de partage.
 *
 * Toutes les mesures portent sur l'année civile demandée, et ne concernent
 * que les panneaux dont la personne est l'autrice (révision de création),
 * sauf mention contraire.
 */
export interface Rewind {
    annee: number;
    username: string;

    // Les volumes, et la place qu'ils donnent dans l'année.
    panneaux: number;
    photos: number;
    objets: number;
    points: number;
    rang: number;
    participants: number;
    // Part des panneaux de l'année attrapés par cette personne, de 0 à 1.
    partDuTotal: number;

    // La répartition par type, du plus fréquent au plus rare, avec le nombre
    // d'autres catcheurs qui ont attrapé ce type dans l'année.
    types: RewindType[];

    // Le rythme : un point par mois de l'année, douze entrées, zéros
    // compris.
    parMois: number[];

    jourRecord?: RewindJour;
    // Plus longue suite de jours consécutifs avec au moins une contribution.
    serie: number;
    joursActifs: number;
    // Le plus court intervalle entre deux panneaux successifs, en secondes.
    catchLePlusRapide?: number;

    premier?: RewindPanneau;
    dernier?: RewindPanneau;
    // Le panneau le plus éloigné du barycentre des autres : hors région s'il
    // y en a un, sinon le plus excentré.
    leplusLointain?: RewindPanneauLointain;

    // La géographie : l'empire, les communes et les départements.
    empire?: RewindEmpire;
    communes: number;
    departements: string[];
    // Les communes les plus fournies, au plus cinq.
    communesTop: RewindCommune[];
    // Somme des distances entre panneaux successifs, en kilomètres. Ce n'est
    // pas un relevé GPS : c'est l'étalement du parcours à vol d'oiseau.
    kilometres: number;

    // Le panneau de quelqu'un d'autre le plus proche d'un des siens.
    voisin?: RewindVoisin;
}

export interface RewindType {
    nom: string;
    nombre: number;
    points: number;
    // Nombre d'autres personnes ayant attrapé ce type dans l'année.
    autresCatcheurs: number;
}

export interface RewindJour {
    date: string; // AAAA-MM-JJ
    nombre: number;
}

export interface RewindPanneau {
    panneauId: number;
    imageId?: number;
    legende?: string;
    createdAt: string; // ISO date string
    commune?: string;
}

export interface RewindPanneauLointain extends RewindPanneau {
    // Distance au barycentre des autres panneaux, en kilomètres.
    distancekm: number;
    horsRegion: boolean;
}

export interface RewindCommune {
    nom: string;
    nombre: number;
}

export interface RewindEmpire {
    // Les panneaux eux-mêmes, en (lat, lng) : un point par panneau sur la
    // carte. Seuls ceux de la région y figurent — ce sont exactement ceux
    // qui ont servi à tracer l'enveloppe.
    points: [number, number][];
    // Sommets de l'enveloppe convexe, en (lat, lng), prêts pour Leaflet.
    enveloppe: [number, number][];
    // L'enveloppe rognée au contour de la région : c'est elle qu'on remplit.
    emprise: [number, number][];
    airekm2: number;
    // Part de la superficie régionale couverte, de 0 à 1.
    partRegion: number;
    // Panneaux écartés du calcul parce qu'ils sont hors région.
    exclus: number;
}

export interface RewindVoisin {
    // Toujours à distance lisible : c'est le point de la carte.
    distanceMetres: number;
    monPanneauId: number;
    sonPanneauId: number;
    sonPseudo: string;
}
