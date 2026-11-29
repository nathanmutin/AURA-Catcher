import { Router } from 'express';
import { asyncHandler } from '../errors';
import { listMesPrises } from '../services/mesPrisesService';
import { getVerifiedUsername, DEVICE_TOKEN_COOKIE } from '../services/authService';

const router = Router();

/**
 * GET /api/mes-prises
 * L'historique de la personne connectée.
 *
 * Aucun pseudo dans l'adresse, volontairement : on ne peut demander que le
 * sien, et il n'y a donc pas d'identifiant à changer dans la barre
 * d'adresse pour aller voir celui du voisin. Un appareil non vérifié n'a
 * pas d'historique du tout.
 */
router.get('/mes-prises', asyncHandler(async (req, res) => {
    const username = await getVerifiedUsername(req.cookies?.[DEVICE_TOKEN_COOKIE]);

    if (!username) {
        res.status(401).json({ error: 'Vérifiez votre pseudo pour retrouver vos prises' });
        return;
    }

    res.json(await listMesPrises(username));
}));

export default router;
