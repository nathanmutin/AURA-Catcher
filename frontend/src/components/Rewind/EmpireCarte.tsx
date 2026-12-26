import React from 'react';
import type { RewindEmpire } from '@shared/types';
import { ENCLAVE_VALREAS, SILHOUETTE_AURA } from './silhouetteAura';
import './EmpireCarte.css';

/**
 * L'empire d'un catcheur : un dessin, pas une carte.
 *
 * Un SVG, la silhouette de la région, l'enveloppe par-dessus et un point
 * par panneau. Ni Leaflet, ni tuiles, ni la moindre requête vers
 * OpenStreetMap : ce qu'on veut montrer ici est une proportion de
 * surface, et un fond routier la noyait sous des informations dont
 * personne n'a l'usage à cette échelle. Au passage, la page du bilan ne
 * charge plus du tout la librairie de cartographie.
 *
 * Trois couches, et c'est volontaire :
 *
 *  - la silhouette, en gris, donne l'étalon : c'est le dénominateur du
 *    pourcentage ;
 *  - l'emprise, en bleu plein, est l'enveloppe rognée au contour réel de
 *    la région. C'est le numérateur, et le rapport des deux surfaces se
 *    lit à l'oeil sans avoir à croire le chiffre sur parole ;
 *  - l'enveloppe entière, en pointillés, montre la figure géométrique dont
 *    l'emprise est tirée, et où elle déborde hors de la région.
 *
 * Plus un point par panneau, pour distinguer un territoire densément
 * couvert d'un autre dont l'élastique n'est tendu que par trois prises
 * isolées.
 *
 * L'enclave des papes est peinte en dernier, par-dessus tout le reste :
 * c'est un trou dans la région, et il doit le rester même quand une
 * enveloppe passe au-dessus. Le serveur la déduit déjà de l'aire
 * régionale, donc le dessin et le pourcentage disent la même chose.
 *
 * Les polygones peuvent manquer — il faut trois positions distinctes pour
 * tendre une enveloppe. La silhouette et les points, eux, restent.
 */

// Les longitudes sont resserrées par le cosinus de la latitude moyenne de
// la région. Sans cette correction, Auvergne-Rhône-Alpes paraîtrait étirée
// d'un tiers en largeur : un degré de longitude y vaut environ 78 km contre
// 111 km pour un degré de latitude.
const K = Math.cos((45.5 * Math.PI) / 180);

// Le dessin est décrit dans un repère de mille unités de large, puis étiré
// par le CSS à la largeur disponible. Les épaisseurs et les rayons ci-
// dessous sont donc dans cette unité-là, et restent proportionnés quelle
// que soit la taille d'écran.
const LARGEUR = 1000;
const MARGE = 12;
// Assez gros pour rester visible une fois le dessin réduit à la largeur
// d'un téléphone, assez petit pour que les prises d'une même ville ne
// fusionnent pas en une seule tache.
const RAYON_POINT = 6.5;

interface Projection {
    versXY: (position: [number, number]) => [number, number];
    hauteur: number;
}

/**
 * Construit la projection qui fait tenir la région — et tout ce qui
 * déborde d'elle — dans le repère du dessin.
 *
 * Le cadrage englobe la silhouette *et* les points fournis : l'enveloppe
 * de quelqu'un qui descend jusqu'à la frontière italienne sort du contour
 * régional, et la rogner au bord du dessin donnerait un trait franc qu'on
 * prendrait pour la limite de son territoire.
 */
function construireProjection(aCouvrir: [number, number][]): Projection {
    const tout = [...SILHOUETTE_AURA, ...aCouvrir];
    const lats = tout.map(([lat]) => lat);
    const lngs = tout.map(([, lng]) => lng);

    const ouest = Math.min(...lngs) * K;
    const est = Math.max(...lngs) * K;
    const sud = Math.min(...lats);
    const nord = Math.max(...lats);

    const echelle = (LARGEUR - 2 * MARGE) / (est - ouest);
    const hauteur = (nord - sud) * echelle + 2 * MARGE;

    return {
        // La latitude croît vers le nord, l'axe des ordonnées d'un SVG vers
        // le bas : d'où la soustraction, qui remet le nord en haut.
        versXY: ([lat, lng]) => [
            (lng * K - ouest) * echelle + MARGE,
            (nord - lat) * echelle + MARGE,
        ],
        hauteur,
    };
}

const enPoints = (positions: [number, number][], projection: Projection) =>
    positions
        .map((position) => projection.versXY(position))
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');

const EmpireCarte: React.FC<{ empire: RewindEmpire }> = ({ empire }) => {
    const aEnveloppe = empire.enveloppe.length >= 3;

    // Recalculé seulement quand l'empire change : la projection parcourt
    // les deux cents sommets de la silhouette et tous les panneaux.
    const projection = React.useMemo(
        () => construireProjection([...empire.points, ...empire.enveloppe]),
        [empire.points, empire.enveloppe],
    );

    // La silhouette ne bouge jamais ; seule l'échelle change. Autant ne pas
    // reprojeter huit cents sommets à chaque rendu.
    const contourRegion = React.useMemo(() => enPoints(SILHOUETTE_AURA, projection), [projection]);
    const contourEnclave = React.useMemo(() => enPoints(ENCLAVE_VALREAS, projection), [projection]);

    return (
        <svg
            className="empire-carte"
            viewBox={`0 0 ${LARGEUR} ${projection.hauteur.toFixed(0)}`}
            role="img"
            aria-label={
                aEnveloppe
                    ? `Carte d'Auvergne-Rhône-Alpes : le territoire couvert par vos ${empire.points.length} panneaux représente ${(empire.partRegion * 100).toFixed(1).replace('.', ',')} % de la région.`
                    : `Carte d'Auvergne-Rhône-Alpes montrant l'emplacement de vos ${empire.points.length} panneaux.`
            }
        >
            <polygon className="empire-silhouette" points={contourRegion} />

            {aEnveloppe && (
                <>
                    <polygon className="empire-emprise" points={enPoints(empire.emprise, projection)} />
                    <polygon className="empire-enveloppe" points={enPoints(empire.enveloppe, projection)} />
                </>
            )}

            <polygon className="empire-enclave" points={contourEnclave} />

            {empire.points.map((position, index) => {
                const [x, y] = projection.versXY(position);
                return <circle className="empire-point" key={index} cx={x} cy={y} r={RAYON_POINT} />;
            })}
        </svg>
    );
};

export default EmpireCarte;
