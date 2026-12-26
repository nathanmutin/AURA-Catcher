import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

/**
 * La géographie de la région, et les quelques opérations qu'elle permet :
 * savoir si un point est dans Auvergne-Rhône-Alpes, retrouver sa commune,
 * et mesurer l'emprise d'une série de panneaux.
 *
 * Tout est local. Aucun appel à une API de géocodage : le Rewind calcule
 * plusieurs milliers de points d'un coup, et dépendre d'un service extérieur
 * pour une page qui doit se charger en une seconde serait une mauvaise
 * affaire. Les contours viennent de france-geojson (données IGN/INSEE),
 * arrondis à quatre décimales — onze mètres, bien assez pour dire dans
 * quelle commune se trouve un panneau — et stockés compressés.
 *
 * Les coordonnées sont en [longitude, latitude], l'ordre de GeoJSON, pour
 * ne pas avoir à retourner les anneaux au chargement. Attention : le reste
 * du projet parle en (lat, lng).
 */

export type Ring = [number, number][];

export interface Commune {
    nom: string;
    code: string;
    departement: string;
    anneaux: Ring[];
    // Rectangle englobant [ouest, sud, est, nord], calculé au chargement :
    // c'est lui qui permet d'écarter 4 091 communes sur 4 092 sans dérouler
    // leurs polygones.
    bbox: [number, number, number, number];
}

interface RegionBrute {
    outer: Ring;
    holes: Ring[];
}

interface CommuneBrute {
    n: string;
    c: string;
    d: string;
    g: Ring[];
}

const DATA_DIR = path.join(__dirname, 'data');

function lireJsonCompresse<T>(fichier: string): T {
    const brut = zlib.gunzipSync(fs.readFileSync(path.join(DATA_DIR, fichier)));
    return JSON.parse(brut.toString('utf8')) as T;
}

// Chargement à la première demande, pas au démarrage : les contours des
// communes pèsent cinq mégaoctets une fois décompressés, et un serveur dont
// personne ne consulte le Rewind n'a aucune raison de les porter.
let regionCache: RegionBrute | null = null;
let communesCache: Commune[] | null = null;

function region(): RegionBrute {
    if (!regionCache) regionCache = lireJsonCompresse<RegionBrute>('region-aura.json.gz');
    return regionCache;
}

function communes(): Commune[] {
    if (!communesCache) {
        communesCache = lireJsonCompresse<CommuneBrute[]>('communes-aura.json.gz').map((brute) => {
            let ouest = Infinity, sud = Infinity, est = -Infinity, nord = -Infinity;
            for (const anneau of brute.g) {
                for (const [lng, lat] of anneau) {
                    if (lng < ouest) ouest = lng;
                    if (lng > est) est = lng;
                    if (lat < sud) sud = lat;
                    if (lat > nord) nord = lat;
                }
            }
            return {
                nom: brute.n,
                code: brute.c,
                departement: brute.d,
                anneaux: brute.g,
                bbox: [ouest, sud, est, nord] as [number, number, number, number],
            };
        });
    }
    return communesCache;
}

/**
 * Point dans un anneau, par lancer de rayon horizontal : on compte les
 * arêtes franchies vers l'ouest, et un nombre impair signifie dedans.
 *
 * Le test `(y1 > y) !== (y2 > y)` traite chaque sommet comme appartenant à
 * l'arête qui en descend et pas à celle qui y monte : sans cette
 * convention, un point exactement à la hauteur d'un sommet compterait deux
 * franchissements au lieu d'un.
 */
function pointDansAnneau(lng: number, lat: number, anneau: Ring): boolean {
    let dedans = false;
    for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
        const [x1, y1] = anneau[i];
        const [x2, y2] = anneau[j];
        if ((y1 > lat) !== (y2 > lat) && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) {
            dedans = !dedans;
        }
    }
    return dedans;
}

/** Le panneau est-il dans la région ? Les trous du contour comptent comme dehors. */
export function dansAura(lat: number, lng: number): boolean {
    const { outer, holes } = region();
    if (!pointDansAnneau(lng, lat, outer)) return false;
    return !holes.some((trou) => pointDansAnneau(lng, lat, trou));
}

/** La commune d'un point, ou null s'il est hors région. */
export function communeDe(lat: number, lng: number): Commune | null {
    for (const commune of communes()) {
        const [ouest, sud, est, nord] = commune.bbox;
        if (lng < ouest || lng > est || lat < sud || lat > nord) continue;
        if (commune.anneaux.some((anneau) => pointDansAnneau(lng, lat, anneau))) return commune;
    }
    return null;
}

/**
 * L'enveloppe convexe d'un nuage de points — le plus petit polygone convexe
 * qui les contient tous, soit l'élastique tendu autour des punaises.
 *
 * Parcours de Monotone Chain : on trie par longitude puis latitude, on
 * remonte la chaîne basse en écartant tout sommet qui fait tourner à
 * droite, puis la chaîne haute en sens inverse. Les points alignés sont
 * écartés eux aussi (`<= 0`), pour ne garder que les vrais sommets.
 */
export function enveloppeConvexe(points: Ring): Ring {
    const uniques = [...new Map(points.map((p) => [`${p[0]},${p[1]}`, p])).values()]
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (uniques.length < 3) return uniques;

    const produitVectoriel = (o: [number, number], a: [number, number], b: [number, number]) =>
        (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

    const chaine = (liste: Ring): Ring => {
        const sortie: Ring = [];
        for (const point of liste) {
            while (sortie.length >= 2 && produitVectoriel(sortie[sortie.length - 2], sortie[sortie.length - 1], point) <= 0) {
                sortie.pop();
            }
            sortie.push(point);
        }
        sortie.pop();
        return sortie;
    };

    return [...chaine(uniques), ...chaine([...uniques].reverse())];
}

/**
 * Découpe un polygone quelconque par une fenêtre convexe (Sutherland–
 * Hodgman) : on rogne le sujet arête de fenêtre par arête de fenêtre, en
 * gardant à chaque passe ce qui est du bon côté et en fabriquant les
 * sommets d'intersection là où le contour traverse.
 *
 * C'est exactement le bon algorithme ici, et dans ce sens-là seulement : la
 * fenêtre doit être convexe — l'enveloppe l'est — tandis que le sujet peut
 * avoir la forme tourmentée qu'il veut — le contour de la région en a une.
 */
export function decouperParFenetreConvexe(sujet: Ring, fenetre: Ring): Ring {
    let sortie = sujet;

    for (let i = 0; i < fenetre.length; i++) {
        const a = fenetre[i];
        const b = fenetre[(i + 1) % fenetre.length];
        const entree = sortie;
        sortie = [];
        if (entree.length === 0) break;

        // Positif à gauche de l'arête a→b, donc à l'intérieur : l'enveloppe
        // sort de `enveloppeConvexe` dans le sens antihoraire.
        const cote = (p: [number, number]) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

        for (let j = 0; j < entree.length; j++) {
            const courant = entree[j];
            const precedent = entree[(j + entree.length - 1) % entree.length];
            const cc = cote(courant);
            const cp = cote(precedent);

            const intersection = (): [number, number] => {
                const t = cp / (cp - cc);
                return [precedent[0] + t * (courant[0] - precedent[0]), precedent[1] + t * (courant[1] - precedent[1])];
            };

            if (cc >= 0) {
                if (cp < 0) sortie.push(intersection());
                sortie.push(courant);
            } else if (cp >= 0) {
                sortie.push(intersection());
            }
        }
    }

    return sortie;
}

// Rayon moyen de la Terre, en kilomètres.
const RAYON_KM = 6371.0088;

/**
 * L'aire d'un anneau en km², par la formule de l'excès sphérique.
 *
 * Une aire plane calculée sur des degrés serait fausse de plusieurs pour
 * cent à la latitude de la région, et d'autant plus que le polygone est
 * étiré nord-sud — ce qui est le cas de l'enveloppe de quelqu'un qui
 * descend la vallée du Rhône. La somme ci-dessous intègre la longitude
 * pondérée par le sinus de la latitude, ce qui donne l'aire réelle sur la
 * sphère. Valeur absolue : le sens de parcours n'a pas à nous occuper.
 */
export function aireAnneauKm2(anneau: Ring): number {
    if (anneau.length < 3) return 0;
    let total = 0;
    for (let i = 0; i < anneau.length; i++) {
        const [x1, y1] = anneau[i];
        const [x2, y2] = anneau[(i + 1) % anneau.length];
        const rad = Math.PI / 180;
        total += (x2 - x1) * rad * (2 + Math.sin(y1 * rad) + Math.sin(y2 * rad));
    }
    return Math.abs((total * RAYON_KM * RAYON_KM) / 2);
}

/** L'aire de la région, trous déduits. Sert de dénominateur au pourcentage. */
export function aireAuraKm2(): number {
    const { outer, holes } = region();
    return aireAnneauKm2(outer) - holes.reduce((somme, trou) => somme + aireAnneauKm2(trou), 0);
}

export interface Empire {
    // Les panneaux retenus, en (lat, lng) : ceux de la région, c'est-à-dire
    // exactement ceux sur lesquels l'enveloppe est tendue.
    points: [number, number][];
    // Les sommets de l'enveloppe, en (lat, lng) cette fois : le front les
    // donne tels quels à Leaflet.
    //
    // Vide quand il n'y a pas de quoi tendre une enveloppe : moins de trois
    // positions distinctes, ou trois positions alignées. Le front affiche
    // alors la carte et ses points sans polygone — mieux vaut une carte
    // sans surface qu'une section qui disparaît sans explication.
    enveloppe: [number, number][];
    // L'enveloppe rognée au contour de la région, à remplir sur la carte.
    emprise: [number, number][];
    airekm2: number;
    partRegion: number;
}

/**
 * L'« empire » d'un catcheur : l'enveloppe convexe de ses panneaux, et la
 * part de la région qu'elle couvre.
 *
 * Le pourcentage porte sur l'intersection de l'enveloppe avec la région, et
 * non sur l'enveloppe entière : celle de quelqu'un qui a attrapé un panneau
 * à Vichy et un autre à Briançon déborde largement sur la Bourgogne et la
 * Provence, et compter ce débord gonflerait le chiffre d'une surface où il
 * n'a jamais mis les pieds.
 *
 * Numérateur et dénominateur sont mesurés par la même formule sur le même
 * contour simplifié : le rapport est donc juste, même si l'aire absolue de
 * la région ressort à 70 700 km² au lieu des 69 711 km² de l'INSEE.
 */
export function calculerEmpire(points: [number, number][]): Empire | null {
    const dedans = points.filter(([lat, lng]) => dansAura(lat, lng));
    // Rien dans la région : il n'y a pas de carte régionale à dessiner.
    if (dedans.length === 0) return null;

    const versLatLng = (anneau: Ring): [number, number][] => anneau.map(([lng, lat]) => [lat, lng]);
    const vide: Empire = { points: dedans, enveloppe: [], emprise: [], airekm2: 0, partRegion: 0 };

    const enveloppe = enveloppeConvexe(dedans.map(([lat, lng]) => [lng, lat] as [number, number]));
    if (enveloppe.length < 3) return vide;

    const { outer, holes } = region();
    const emprise = decouperParFenetreConvexe(outer, enveloppe);
    const aireTrous = holes.reduce((somme, trou) => {
        const rogne = decouperParFenetreConvexe(trou, enveloppe);
        return somme + (rogne.length >= 3 ? aireAnneauKm2(rogne) : 0);
    }, 0);
    const airekm2 = Math.max(0, aireAnneauKm2(emprise) - aireTrous);

    return {
        points: dedans,
        enveloppe: versLatLng(enveloppe),
        emprise: versLatLng(emprise),
        airekm2,
        partRegion: airekm2 / aireAuraKm2(),
    };
}

// Le contour complet compte huit mille sommets. Dessiné sur une image de
// partage, où la région ne fait que quelques centaines de pixels de large,
// l'essentiel ne se voit pas : on le réduit une fois pour toutes.
//
// 0,01° fait environ 800 m. C'est deux fois plus grossier que la
// silhouette du site, qui est regardée en grand sur un écran, et déjà plus
// fin qu'un pixel de la fiche.
const TOLERANCE_DESSIN = 0.01;

// Les longitudes sont resserrées par le cosinus de la latitude moyenne de
// la région avant d'être comparées : sans ça, la tolérance serait un tiers
// plus permissive en longitude qu'en latitude, et le contour se
// simplifierait de travers.
const K_LONGITUDE = Math.cos((45.5 * Math.PI) / 180);

/** Distance d'un point au segment [a, b], dans le repère resserré. */
function distanceAuSegment(p: [number, number], a: [number, number], b: [number, number]): number {
    const px = p[0] * K_LONGITUDE, py = p[1];
    const ax = a[0] * K_LONGITUDE, ay = a[1];
    const bx = b[0] * K_LONGITUDE, by = b[1];

    const dx = bx - ax, dy = by - ay;
    const longueurCarree = dx * dx + dy * dy;
    // Segment dégénéré : la distance au segment est celle au point.
    if (longueurCarree === 0) return Math.hypot(px - ax, py - ay);

    // Projection orthogonale, bornée aux extrémités du segment.
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / longueurCarree));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Douglas-Peucker : garde les sommets qui s'écartent de plus de `tolerance`
 * de la ligne qu'on tracerait sans eux.
 *
 * Écrit en boucle et non par récursion : le contour complet déclencherait
 * huit mille appels imbriqués sur ses parties les plus découpées.
 */
function simplifier(ligne: Ring, tolerance: number): Ring {
    if (ligne.length < 3) return ligne;

    const garde = new Array<boolean>(ligne.length).fill(false);
    garde[0] = true;
    garde[ligne.length - 1] = true;

    const aTraiter: [number, number][] = [[0, ligne.length - 1]];
    while (aTraiter.length > 0) {
        const [debut, fin] = aTraiter.pop()!;
        let pire = 0;
        let indexPire = -1;

        for (let i = debut + 1; i < fin; i++) {
            const ecart = distanceAuSegment(ligne[i], ligne[debut], ligne[fin]);
            if (ecart > pire) {
                pire = ecart;
                indexPire = i;
            }
        }

        if (pire > tolerance) {
            garde[indexPire] = true;
            aTraiter.push([debut, indexPire], [indexPire, fin]);
        }
    }

    return ligne.filter((_, index) => garde[index]);
}

let contourDessinCache: Ring | null = null;

/**
 * Le contour de la région, réduit pour être dessiné.
 *
 * Il ne sert qu'à ça. Rien ici ne doit décider si un panneau est dans la
 * région, ni entrer dans un calcul d'aire : ces questions se tranchent sur
 * le contour complet, que `region()` garde intact.
 */
export function contourDessin(): Ring {
    if (!contourDessinCache) contourDessinCache = simplifier(region().outer, TOLERANCE_DESSIN);
    return contourDessinCache;
}
