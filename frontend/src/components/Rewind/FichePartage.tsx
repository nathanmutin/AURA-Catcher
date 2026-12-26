import React, { useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { rewindFicheUrl } from '../../api/client';
import './FichePartage.css';

/**
 * La fiche récapitulative, à montrer et à envoyer.
 *
 * C'est une image, pas un lien : le bilan est réservé aux comptes
 * enregistrés, et une adresse publique devinable à partir d'un pseudo
 * reviendrait à publier le journal de chasse de tout le monde. En
 * fabriquant un fichier, on laisse à son propriétaire le choix de le
 * montrer, et à qui.
 *
 * Deux boutons plutôt qu'un : « Partager » ouvre la feuille de partage du
 * téléphone, ce qui est le geste attendu sur mobile, mais l'API n'existe
 * pas sur tous les navigateurs de bureau et refuse parfois les fichiers.
 * « Enregistrer » marche partout, et reste là même quand l'autre
 * fonctionne.
 */
const FichePartage: React.FC<{ annee: number }> = ({ annee }) => {
    const [etat, setEtat] = useState<'repos' | 'travail' | 'erreur'>('repos');

    const url = rewindFicheUrl(annee);
    const nomFichier = `aura-catcher-rewind-${annee}.jpg`;

    const partager = async () => {
        setEtat('travail');
        try {
            // L'image est servie derrière le cookie d'appareil : on la
            // récupère ici, dans la session de la personne, plutôt que de
            // confier l'adresse au système de partage, qui la demanderait
            // sans cookie et n'obtiendrait qu'un 401.
            const reponse = await fetch(url, { credentials: 'include' });
            if (!reponse.ok) throw new Error('fiche indisponible');

            const fichier = new File([await reponse.blob()], nomFichier, { type: 'image/jpeg' });

            if (navigator.canShare?.({ files: [fichier] })) {
                await navigator.share({ files: [fichier], title: `AURA Catcher Rewind ${annee}` });
            } else {
                // Pas de feuille de partage : on retombe sur le
                // téléchargement, pour que le bouton fasse toujours quelque
                // chose plutôt que de rester inerte.
                const lien = document.createElement('a');
                lien.href = URL.createObjectURL(fichier);
                lien.download = nomFichier;
                lien.click();
                URL.revokeObjectURL(lien.href);
            }
            setEtat('repos');
        } catch (err) {
            // Fermer la feuille de partage lève une AbortError : ce n'est pas
            // une panne, et afficher une erreur serait trompeur.
            setEtat(err instanceof DOMException && err.name === 'AbortError' ? 'repos' : 'erreur');
        }
    };

    return (
        <div className="fiche-partage">
            <img
                className="fiche-apercu"
                src={url}
                alt={`Fiche récapitulative de votre année ${annee}`}
                width={1200}
                height={630}
                loading="lazy"
            />

            <div className="fiche-actions">
                <button type="button" className="fiche-bouton" onClick={partager} disabled={etat === 'travail'}>
                    <Share2 size={18} /> {etat === 'travail' ? 'Préparation...' : 'Partager'}
                </button>
                <a className="fiche-bouton fiche-bouton-secondaire" href={url} download={nomFichier}>
                    <Download size={18} /> Enregistrer
                </a>
            </div>

            {etat === 'erreur' && (
                <p className="fiche-erreur">
                    La fiche n'a pas pu être préparée. Vous pouvez toujours l'enregistrer puis l'envoyer vous-même.
                </p>
            )}
        </div>
    );
};

export default FichePartage;
