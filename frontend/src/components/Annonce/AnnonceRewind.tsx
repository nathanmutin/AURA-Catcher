import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import FormModal from '../PanelForm/FormModal';
import { useIdentity } from '../../hooks/useIdentity';
import { STORAGE_KEYS } from '../../utils/constants';
import { anneeDuBilan } from '../../utils/dates';
import './AnnonceRewind.css';

/**
 * L'identifiant de cette annonce-ci, écrit en dur et non dérivé de l'année.
 *
 * C'est ce qui la rend ponctuelle : une fois vue, elle ne revient jamais.
 * Une prochaine annonce se fera en changeant cette valeur, décision par
 * décision — pas toute seule au changement d'année.
 */
const ANNONCE = 'rewind-2026';

/**
 * L'annonce du bilan annuel, à la première visite qui suit sa mise en
 * ligne, et une seule fois.
 *
 * Le bilan demande un pseudo protégé, ce qui en fait une nouveauté à deux
 * entrées : ceux qui en ont un y vont directement, les autres apprennent
 * ici ce qu'ils y gagneraient. Comme le site connaît déjà le pseudo sous
 * lequel ils chassent, l'annonce le leur nomme plutôt que de les renvoyer
 * vers un formulaire vide — c'est leur bilan, pas un compte à créer.
 */
const AnnonceRewind: React.FC = () => {
    const { username, isLoading } = useIdentity();
    const { pathname } = useLocation();
    const [ferme, setFerme] = useState(false);

    // Valeurs lues une fois pour toutes, au montage : l'annonce s'affiche
    // d'après l'état d'alors et ne doit pas se raviser quand elle-même, ou
    // autre chose, écrit dans le stockage local.
    const [dejaVue] = useState(() => localStorage.getItem(STORAGE_KEYS.LAST_ANNOUNCEMENT) === ANNONCE);
    const [pseudoConnu] = useState(() => localStorage.getItem(STORAGE_KEYS.LAST_AUTHOR));
    // Une annonce n'est pas une page : elle ne suit pas d'un écran à l'autre.
    const [cheminInitial] = useState(pathname);

    const annee = anneeDuBilan(new Date());

    const aSaPlace =
        !ferme &&
        !dejaVue &&
        pathname === cheminInitial &&
        // Annoncer le bilan à quelqu'un qui le lit déjà, ou recouvrir le
        // formulaire vers lequel on l'envoie, serait une gêne pure.
        !pathname.startsWith('/rewind') &&
        pathname !== '/compte' &&
        // Le texte dépend du pseudo : mieux vaut le montrer un instant plus
        // tard que le voir changer sous les yeux.
        !isLoading;

    // Marquée vue dès qu'elle paraît, et non à la fermeture : « une seule
    // fois » doit tenir même si la page est rechargée sans y toucher.
    useEffect(() => {
        if (aSaPlace) localStorage.setItem(STORAGE_KEYS.LAST_ANNOUNCEMENT, ANNONCE);
    }, [aSaPlace]);

    if (!aSaPlace) return null;

    const fermer = () => setFerme(true);

    return (
        <FormModal title={`AURA Catcher Rewind ${annee}`} onClose={fermer} className="annonce-card" dismissOnBackdrop>
            <p className="annonce-texte">
                Vos panneaux, votre territoire, votre meilleure journée : votre année de chasse tient
                maintenant en une page, à vous seul.
            </p>

            {username ? (
                <>
                    <p className="annonce-texte">
                        Le vôtre vous attend sous le nom <strong>{username}</strong>.
                    </p>
                    <Link className="annonce-action" to={`/rewind/${annee}`} onClick={fermer}>
                        <Sparkles size={18} /> Voir mon bilan {annee}
                    </Link>
                </>
            ) : (
                <>
                    <p className="annonce-texte">
                        {pseudoConnu ? (
                            <>
                                Vos prises sont signées <strong>{pseudoConnu}</strong>. Protégez ce pseudo
                                et le vôtre s'ouvrira : personne d'autre ne le verra.
                            </>
                        ) : (
                            <>
                                Il faut un pseudo protégé pour ouvrir le sien : c'est ce qui permet de
                                reconnaître vos panneaux, et personne d'autre ne verra votre bilan.
                            </>
                        )}
                    </p>
                    <Link className="annonce-action" to="/compte" onClick={fermer}>
                        <Sparkles size={18} /> {pseudoConnu ? `Protéger ${pseudoConnu}` : 'Protéger mon pseudo'}
                    </Link>
                </>
            )}

            <button type="button" className="annonce-plus-tard" onClick={fermer}>
                Plus tard
            </button>
        </FormModal>
    );
};

export default AnnonceRewind;
