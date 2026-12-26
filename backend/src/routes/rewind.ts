import { Router } from 'express';
import { asyncHandler, AppError } from '../errors';
import { construireRewind } from '../services/rewindService';
import { renderRewindCard } from '../rewindCard';
import { getVerifiedUsername, DEVICE_TOKEN_COOKIE } from '../services/authService';

const router = Router();

// Avant 2026, il n'y avait pas de panneaux en base ; au-delà de l'année en
// cours, il n'y a rien à bilan. Bornes vérifiées plutôt que confiance au
// paramètre : YEAR(...) = 'n'importe quoi' passerait sans broncher.
const PREMIERE_ANNEE = 2026;

function parseAnnee(brut: string | string[]): number {
    const annee = Number(brut);
    if (!Number.isInteger(annee) || annee < PREMIERE_ANNEE || annee > new Date().getFullYear()) {
        throw new AppError(404, "Il n'y a pas de bilan pour cette année.");
    }
    return annee;
}

/**
 * Le bilan de la personne connectée pour une année.
 *
 * Même règle que « Mes prises » : pas de pseudo dans l'adresse, et un
 * appareil non vérifié n'a pas de bilan du tout. On ne peut donc consulter
 * que le sien, et il n'y a aucun identifiant à changer dans la barre
 * d'adresse pour aller voir celui du voisin.
 */
router.get('/rewind/:annee', asyncHandler(async (req, res) => {
    const annee = parseAnnee(req.params.annee);
    const username = await getVerifiedUsername(req.cookies?.[DEVICE_TOKEN_COOKIE]);

    if (!username) {
        res.status(401).json({ error: 'Vérifiez votre pseudo pour découvrir votre bilan' });
        return;
    }

    res.json(await construireRewind(username, annee));
}));

/**
 * GET /api/rewind/:annee/fiche.jpg
 * La même chose en image, à enregistrer ou à envoyer.
 *
 * Protégée exactement comme le bilan : c'est un fichier que son
 * propriétaire récupère, pas une adresse publique qu'un lecteur de lien
 * pourrait aller chercher. Partager la fiche, c'est partager l'image.
 */
router.get('/rewind/:annee/fiche.jpg', asyncHandler(async (req, res) => {
    const annee = parseAnnee(req.params.annee);
    const username = await getVerifiedUsername(req.cookies?.[DEVICE_TOKEN_COOKIE]);

    if (!username) {
        res.status(401).json({ error: 'Vérifiez votre pseudo pour découvrir votre bilan' });
        return;
    }

    const rewind = await construireRewind(username, annee);
    const image = await renderRewindCard(rewind);

    // Nom de fichier lisible : c'est celui que la personne verra dans ses
    // téléchargements, et celui qui partira dans la messagerie.
    res.type('jpeg')
        .set('Content-Disposition', `inline; filename="aura-catcher-rewind-${annee}.jpg"`)
        // Privée : la fiche dépend du cookie, un cache partagé n'a rien à
        // faire avec. Courte : le bilan de l'année en cours bouge encore.
        .set('Cache-Control', 'private, max-age=300')
        .send(image);
}));

export default router;
