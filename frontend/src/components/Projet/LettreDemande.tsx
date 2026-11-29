import React, { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { buildLettre } from './lettre';
import './LettreDemande.css';

const NOM_FICHIER = 'demande-documents-panneaux-region.pdf';

interface Champs {
    nom: string;
    adresse: string;
    codePostal: string;
    ville: string;
    courriel: string;
}

const CHAMPS_VIDES: Champs = { nom: '', adresse: '', codePostal: '', ville: '', courriel: '' };

/**
 * Le formulaire qui fabrique la lettre de demande.
 *
 * Tout se passe dans le navigateur : les coordonnées saisies servent à
 * écrire le PDF et ne sont ni envoyées au serveur, ni conservées. C'est
 * aussi ce qui permet de proposer ce formulaire sans rien promettre sur ce
 * qu'on ferait d'une liste de noms et d'adresses.
 */
const LettreDemande: React.FC = () => {
    const [champs, setChamps] = useState<Champs>(CHAMPS_VIDES);
    const [reponseElectronique, setReponseElectronique] = useState(true);
    const [enCours, setEnCours] = useState(false);
    const [erreur, setErreur] = useState('');

    const modifier = (champ: keyof Champs) => (event: React.ChangeEvent<HTMLInputElement>) => {
        setChamps((precedent) => ({ ...precedent, [champ]: event.target.value }));
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setErreur('');
        setEnCours(true);
        try {
            // Chargée seulement maintenant : inutile d'imposer le poids de la
            // bibliothèque PDF à qui vient lire la page.
            const { telechargerLettre } = await import('./lettrePdf');
            await telechargerLettre(
                buildLettre({
                    ...champs,
                    // Le champ courriel est masqué quand on demande une
                    // réponse postale : il ne doit pas pour autant finir
                    // imprimé sur la lettre. Ce qui ne se voit pas ne part pas.
                    courriel: reponseElectronique ? champs.courriel : '',
                    reponseElectronique,
                    date: new Date(),
                }),
                NOM_FICHIER
            );
        } catch (err) {
            console.error(err);
            setErreur("La lettre n'a pas pu être fabriquée. Réessayez, ou écrivez-nous.");
        } finally {
            setEnCours(false);
        }
    };

    return (
        <form className="lettre-form" onSubmit={handleSubmit}>
            <div className="lettre-group">
                <label htmlFor="lettre-nom">Nom et prénom</label>
                <input id="lettre-nom" type="text" value={champs.nom} onChange={modifier('nom')} required autoComplete="name" />
            </div>

            <div className="lettre-group">
                <label htmlFor="lettre-adresse">Adresse</label>
                <input id="lettre-adresse" type="text" value={champs.adresse} onChange={modifier('adresse')} required autoComplete="street-address" placeholder="12 rue de la République" />
            </div>

            <div className="lettre-row">
                <div className="lettre-group lettre-group--cp">
                    <label htmlFor="lettre-cp">Code postal</label>
                    <input id="lettre-cp" type="text" inputMode="numeric" value={champs.codePostal} onChange={modifier('codePostal')} required autoComplete="postal-code" />
                </div>
                <div className="lettre-group">
                    <label htmlFor="lettre-ville">Ville</label>
                    <input id="lettre-ville" type="text" value={champs.ville} onChange={modifier('ville')} required autoComplete="address-level2" />
                </div>
            </div>

            <fieldset className="lettre-fieldset">
                <legend>Comment souhaitez-vous recevoir les documents ?</legend>
                <label className="lettre-choix">
                    <input type="radio" name="reponse" checked={reponseElectronique} onChange={() => setReponseElectronique(true)} />
                    <span>Par courriel, dans un format réutilisable</span>
                </label>
                <label className="lettre-choix">
                    <input type="radio" name="reponse" checked={!reponseElectronique} onChange={() => setReponseElectronique(false)} />
                    <span>Par courrier postal</span>
                </label>
            </fieldset>

            {reponseElectronique && (
                <div className="lettre-group">
                    <label htmlFor="lettre-courriel">Courriel</label>
                    <input id="lettre-courriel" type="email" value={champs.courriel} onChange={modifier('courriel')} required autoComplete="email" />
                </div>
            )}

            {erreur && <p className="lettre-erreur">{erreur}</p>}

            <button type="submit" className="btn-primary lettre-submit" disabled={enCours}>
                <Download size={18} />
                {enCours ? 'Préparation...' : 'Télécharger la lettre (PDF)'}
            </button>

            <p className="lettre-apres">
                Imprimez, signez, et postez à la Région. Vous pouvez aussi envoyer la lettre par courriel à l'adresse <a href="mailto:prada@auvergnerhonealpes.fr">prada@auvergnerhonealpes.fr</a>.
            </p>
        </form>
    );
};

export default LettreDemande;
