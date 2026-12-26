export const STORAGE_KEYS = {
    LAST_AUTHOR: 'lastAuthor',
    // Posé par l'épreuve anti-robot quand elle est résolue ; sert aussi à
    // reconnaître quelqu'un qui est déjà venu.
    LAST_VISIT: 'lastVisitTimestamp',
    // La dernière annonce ponctuelle affichée, par son identifiant : une
    // annonce déjà vue ne revient pas, une nouvelle s'affiche.
    LAST_ANNOUNCEMENT: 'annonceVue',
} as const;
