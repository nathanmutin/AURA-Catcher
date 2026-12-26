import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
    CalendarDays, Flame, Footprints, Map as MapIcon, MapPin,
    Share2, Sparkles, Timer, Trophy, Users,
} from 'lucide-react';
import type { Rewind, RewindPanneau } from '@shared/types';
import { fetchRewind, photoUrl } from '../api/client';
import { ApiError } from '../api/apiClient';
import { useIdentity } from '../hooks/useIdentity';
import Histogramme from '../components/Rewind/Histogramme';
import EmpireCarte from '../components/Rewind/EmpireCarte';
import FichePartage from '../components/Rewind/FichePartage';
import './RewindPage.css';

/**
 * Le bilan annuel — « AURA Catcher Rewind ».
 *
 * Une page qui se fait défiler, une mesure par carte : chaque carte dit un
 * chiffre et la phrase qui le rend lisible. Le fil suit un ordre voulu —
 * ce qu'on a fait, puis quand, puis où, puis les curiosités, puis la fiche
 * à partager — et les cartes sans matière disparaissent plutôt que de
 * s'afficher à zéro.
 *
 * Réservée aux pseudos vérifiés, comme « Mes prises » : le serveur refuse
 * un appareil non vérifié, et il n'y a pas de pseudo dans l'adresse.
 */

const MOIS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const nombre = (valeur: number) => new Intl.NumberFormat('fr-FR').format(valeur);

const pourcent = (part: number, decimales = 1) =>
    `${(part * 100).toFixed(decimales).replace('.', ',')} %`;

// Zéro prend le singulier en français : « 0 panneau », « 1 panneau », « 2 panneaux ».
const pluriel = (n: number, singulier: string, pluriels = `${singulier}s`) => (n > 1 ? pluriels : singulier);

const dateLongue = (iso: string) => new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long',
}).format(new Date(iso));

/** « 8 secondes », « 3 minutes », « 2 heures ». */
function duree(secondes: number): string {
    if (secondes < 60) return `${secondes} ${pluriel(secondes, 'seconde')}`;
    if (secondes < 3600) {
        const minutes = Math.round(secondes / 60);
        return `${minutes} ${pluriel(minutes, 'minute')}`;
    }
    const heures = Math.round(secondes / 3600);
    return `${heures} ${pluriel(heures, 'heure')}`;
}

/** Le nom du mois le plus fourni, et son compte. */
function moisFort(parMois: number[]): { nom: string; nombre: number } | null {
    const maximum = Math.max(...parMois);
    if (maximum === 0) return null;
    return { nom: MOIS_LONGS[parMois.indexOf(maximum)], nombre: maximum };
}

interface CarteProps {
    icone: React.ReactNode;
    titre: string;
    children: React.ReactNode;
}

const Carte: React.FC<CarteProps> = ({ icone, titre, children }) => (
    <section className="rewind-carte">
        <h2 className="rewind-carte-titre">
            <span className="rewind-carte-icone" aria-hidden="true">{icone}</span>
            {titre}
        </h2>
        {children}
    </section>
);

/** Un panneau avec sa vignette, pour les cartes qui en désignent un. */
const Vignette: React.FC<{ panneau: RewindPanneau; legendeParDefaut: string }> = ({ panneau, legendeParDefaut }) => (
    <Link className="rewind-vignette" to={`/?panneauId=${panneau.panneauId}`}>
        {panneau.imageId !== undefined && (
            <img src={photoUrl(panneau.imageId, 'small')} alt="" loading="lazy" />
        )}
        <span className="rewind-vignette-texte">
            <strong>{panneau.legende || legendeParDefaut}</strong>
            <span>
                {dateLongue(panneau.createdAt)}
                {panneau.commune ? ` — ${panneau.commune}` : ''}
            </span>
        </span>
    </Link>
);

const RewindPage: React.FC = () => {
    const { annee: anneeBrute } = useParams();
    const annee = Number(anneeBrute);
    const { username, isLoading: identiteEnCours } = useIdentity();

    const { data: rewind, isLoading, error } = useQuery<Rewind>({
        queryKey: ['rewind', annee],
        queryFn: () => fetchRewind(annee),
        // Inutile de demander le bilan tant qu'on sait qu'il sera refusé.
        enabled: Number.isInteger(annee) && Boolean(username),
        staleTime: 10 * 60 * 1000,
    });

    if (!Number.isInteger(annee)) {
        return (
            <div className="rewind-page rewind-message">
                <p>Il n'y a pas de bilan pour cette année.</p>
                <Link to={`/rewind/${new Date().getFullYear()}`}>Voir le bilan de cette année</Link>
            </div>
        );
    }

    if (identiteEnCours || (isLoading && username)) {
        return <div className="rewind-page rewind-message"><p>Préparation de votre bilan...</p></div>;
    }

    // Le pseudo vérifié est la condition d'entrée : plutôt qu'une porte
    // close, la page explique ce qu'il y a derrière et où aller le chercher.
    if (!username || (error instanceof ApiError && error.status === 401)) {
        return (
            <div className="rewind-page rewind-message">
                <h1>AURA Catcher Rewind {annee}</h1>
                <p>
                    Votre bilan de l'année — vos panneaux, votre territoire, votre rythme de chasse — n'est
                    visible que par vous. Il faut donc un pseudo vérifié sur cet appareil pour y accéder.
                </p>
                <Link className="rewind-lien-action" to="/compte">Vérifier mon pseudo</Link>
            </div>
        );
    }

    if (error || !rewind) {
        return (
            <div className="rewind-page rewind-message">
                <p>Votre bilan n'a pas pu être calculé pour l'instant. Réessayez dans un moment.</p>
            </div>
        );
    }

    if (rewind.panneaux === 0 && rewind.photos === 0 && rewind.objets === 0) {
        return (
            <div className="rewind-page rewind-message">
                <h1>AURA Catcher Rewind {annee}</h1>
                <p>Rien à votre nom en {annee}. L'année n'est peut-être pas finie.</p>
                <Link className="rewind-lien-action" to="/?ajouter=1">Attraper un panneau</Link>
            </div>
        );
    }

    const mois = moisFort(rewind.parMois);
    const principal = rewind.types[0];
    // Sans trois positions distinctes, il n'y a pas d'enveloppe : la carte
    // reste, avec ses points, mais la mesure de surface n'a pas de sens.
    const empireTendu = (rewind.empire?.enveloppe.length ?? 0) >= 3;

    return (
        <div className="rewind-page">
            <header className="rewind-entete">
                <p className="rewind-marque">AURA Catcher Rewind</p>
                <h1 className="rewind-annee">{annee}</h1>
                <p className="rewind-pseudo">{rewind.username}</p>
            </header>

            <Carte icone={<Trophy size={20} />} titre="Votre année en chiffres">
                <div className="rewind-chiffres">
                    <div><strong>{nombre(rewind.panneaux)}</strong><span>{pluriel(rewind.panneaux, 'panneau', 'panneaux')}</span></div>
                    {rewind.photos > 0 && (
                        <div><strong>{nombre(rewind.photos)}</strong><span>{pluriel(rewind.photos, 'photo')} {pluriel(rewind.photos, 'ajoutée', 'ajoutées')}</span></div>
                    )}
                    {rewind.objets > 0 && (
                        <div><strong>{nombre(rewind.objets)}</strong><span>{pluriel(rewind.objets, 'objet')}</span></div>
                    )}
                    <div><strong>{nombre(rewind.points)}</strong><span>points</span></div>
                </div>
                <p className="rewind-phrase">
                    Vous êtes <strong>{rewind.rang}<sup>{rewind.rang === 1 ? 'er' : 'e'}</sup></strong> des{' '}
                    {nombre(rewind.participants)} catcheurs de l'année, avec{' '}
                    <strong>{pourcent(rewind.partDuTotal)}</strong> des panneaux recensés en {annee}.
                </p>
            </Carte>

            {principal && (
                <Carte icone={<Sparkles size={20} />} titre="Votre signature">
                    <p className="rewind-phrase">
                        Votre type de prédilection : <strong>{principal.nom}</strong>, {nombre(principal.nombre)} fois.{' '}
                        {principal.autresCatcheurs === 0
                            ? "Personne d'autre n'en a attrapé cette année."
                            : `${nombre(principal.autresCatcheurs)} ${pluriel(principal.autresCatcheurs, 'autre personne en a attrapé', 'autres personnes en ont attrapé')} cette année.`}
                    </p>
                    <ul className="rewind-types">
                        {rewind.types.map((type) => (
                            <li key={type.nom}>
                                <span className="rewind-type-nom">{type.nom}</span>
                                <span className="rewind-type-jauge">
                                    <span style={{ width: `${(type.nombre / principal.nombre) * 100}%` }} />
                                </span>
                                <span className="rewind-type-nombre">{nombre(type.nombre)}</span>
                            </li>
                        ))}
                    </ul>
                </Carte>
            )}

            {mois && (
                <Carte icone={<CalendarDays size={20} />} titre="Votre rythme">
                    <p className="rewind-phrase">
                        Votre meilleur mois : <strong>{mois.nom}</strong>, avec {nombre(mois.nombre)}{' '}
                        {pluriel(mois.nombre, 'panneau', 'panneaux')}. Vous avez chassé{' '}
                        <strong>{nombre(rewind.joursActifs)}</strong> {pluriel(rewind.joursActifs, 'jour')} dans l'année.
                    </p>
                    <Histogramme
                        valeurs={rewind.parMois}
                        etiquettes={MOIS}
                        resume={`Panneaux par mois : ${rewind.parMois.map((n, i) => `${MOIS_LONGS[i]} ${n}`).join(', ')}.`}
                    />
                </Carte>
            )}

            <Carte icone={<Flame size={20} />} titre="Vos records">
                <div className="rewind-chiffres">
                    {rewind.jourRecord && (
                        <div>
                            <strong>{nombre(rewind.jourRecord.nombre)}</strong>
                            <span>en une journée, le {dateLongue(`${rewind.jourRecord.date}T12:00:00`)}</span>
                        </div>
                    )}
                    <div><strong>{nombre(rewind.serie)}</strong><span>{pluriel(rewind.serie, 'jour')} d'affilée</span></div>
                    {rewind.catchLePlusRapide !== undefined && (
                        <div><strong>{duree(rewind.catchLePlusRapide)}</strong><span>entre deux panneaux</span></div>
                    )}
                </div>
            </Carte>

            {rewind.empire && (
                <Carte icone={<MapIcon size={20} />} titre="Votre empire">
                    {empireTendu ? (
                        <p className="rewind-phrase">
                            L'élastique tendu autour de vos panneaux enferme{' '}
                            <strong>{nombre(Math.round(rewind.empire.airekm2))} km²</strong> de la région, soit{' '}
                            <strong>{pourcent(rewind.empire.partRegion)}</strong> de l'Auvergne-Rhône-Alpes.
                        </p>
                    ) : (
                        <p className="rewind-phrase">
                            Vos <strong>{nombre(rewind.empire.points.length)}</strong>{' '}
                            {pluriel(rewind.empire.points.length, 'panneau', 'panneaux')} de la région, sur la carte.
                        </p>
                    )}
                    <EmpireCarte empire={rewind.empire} />
                    <p className="rewind-note">
                        Un point par panneau.{' '}
                        {empireTendu
                            ? "En plein, la part de la région réellement couverte ; en pointillés, l'enveloppe entière, qui déborde là où la région s'arrête."
                            : "Il faut au moins trois panneaux à des endroits différents pour tendre une enveloppe et mesurer un territoire."}
                        {rewind.empire.exclus > 0 && (
                            <> {nombre(rewind.empire.exclus)} {pluriel(rewind.empire.exclus, 'panneau', 'panneaux')} hors région{' '}
                            {pluriel(rewind.empire.exclus, 'a été écarté', 'ont été écartés')} du calcul.</>
                        )}
                    </p>
                </Carte>
            )}

            {rewind.communes > 0 && (
                <Carte icone={<MapPin size={20} />} titre="Votre territoire">
                    <div className="rewind-chiffres">
                        <div><strong>{nombre(rewind.communes)}</strong><span>{pluriel(rewind.communes, 'commune')}</span></div>
                        <div><strong>{rewind.departements.length}</strong><span>{pluriel(rewind.departements.length, 'département')}</span></div>
                        <div><strong>{nombre(Math.round(rewind.kilometres))} km</strong><span>d'étalement</span></div>
                    </div>
                    <ul className="rewind-communes">
                        {rewind.communesTop.map((commune) => (
                            <li key={commune.nom}>
                                <strong>{commune.nom}</strong> {nombre(commune.nombre)}
                            </li>
                        ))}
                    </ul>
                    <p className="rewind-note">
                        Les kilomètres mesurent l'étalement de vos panneaux à vol d'oiseau, d'un panneau au
                        suivant dans l'ordre où vous les avez attrapés — pas la route parcourue.
                    </p>
                </Carte>
            )}

            {rewind.premier && (
                <Carte icone={<Footprints size={20} />} titre="Le premier et le dernier">
                    <Vignette panneau={rewind.premier} legendeParDefaut="Premier panneau de l'année" />
                    {rewind.dernier && (
                        <Vignette panneau={rewind.dernier} legendeParDefaut="Dernier panneau de l'année" />
                    )}
                </Carte>
            )}

            {rewind.leplusLointain && (
                <Carte icone={<Timer size={20} />} titre="Le plus lointain">
                    <p className="rewind-phrase">
                        {rewind.leplusLointain.horsRegion
                            ? <>Celui-là n'est même pas dans la région : <strong>{nombre(Math.round(rewind.leplusLointain.distancekm))} km</strong> à l'écart de tous les autres.</>
                            : <>À <strong>{nombre(Math.round(rewind.leplusLointain.distancekm))} km</strong> du centre de gravité de vos autres prises.</>}
                    </p>
                    <Vignette panneau={rewind.leplusLointain} legendeParDefaut="Panneau le plus lointain" />
                </Carte>
            )}

            {rewind.voisin && (
                <Carte icone={<Users size={20} />} titre="Votre voisin de panneau">
                    <p className="rewind-phrase">
                        Le panneau de <strong>{rewind.voisin.sonPseudo}</strong> le plus proche d'un des vôtres
                        est à <strong>{rewind.voisin.distanceMetres < 1000
                            ? `${nombre(rewind.voisin.distanceMetres)} m`
                            : `${nombre(Math.round(rewind.voisin.distanceMetres / 1000))} km`}</strong>.
                        {rewind.voisin.distanceMetres < 50 && ' Vous vous êtes croisés sans le savoir.'}
                    </p>
                    <p className="rewind-liens-paire">
                        <Link to={`/?panneauId=${rewind.voisin.monPanneauId}`}>Le vôtre</Link>
                        <Link to={`/?panneauId=${rewind.voisin.sonPanneauId}`}>Le sien</Link>
                    </p>
                </Carte>
            )}

            <Carte icone={<Share2 size={20} />} titre="Votre fiche">
                <p className="rewind-phrase">
                    Le résumé de votre année en une image. Votre bilan complet reste privé : seule cette
                    fiche sort d'ici, et seulement si vous l'envoyez.
                </p>
                <FichePartage annee={annee} />
            </Carte>

            <p className="rewind-pied">
                <Link to="/compte">Retour au compte</Link>
            </p>
        </div>
    );
};

export default RewindPage;
