import { withConnection } from '../db';
import { distanceMeters } from '../geo';
import { calculerEmpire, communeDe, dansAura } from '../geoRegion';
import {
    Rewind,
    RewindCommune,
    RewindPanneau,
    RewindType,
    RewindVoisin,
} from '../types';

/**
 * Le bilan annuel d'un catcheur — « AURA Catcher Rewind ».
 *
 * Tout est recalculé à la demande, sans table ni colonne supplémentaire :
 * la base contient déjà la date, l'auteur, la position et le type de chaque
 * panneau, et le reste n'est qu'arithmétique. Rien n'est stocké non plus,
 * pour que le bilan de l'année en cours reste juste au fil des jours.
 *
 * Le parti pris de fond : on charge en mémoire tous les panneaux de
 * l'année, pas seulement ceux de la personne. Plusieurs mesures — le rang,
 * la part du total, la rareté d'un type, le panneau voisin — n'ont de sens
 * que par comparaison avec les autres, et quinze cents lignes tiennent dans
 * un mouchoir de poche. Une poignée de requêtes vaut mieux ici qu'une
 * douzaine d'agrégats SQL qu'il faudrait garder cohérents entre eux.
 */

// Au-delà de cette distance du barycentre de ses autres panneaux, un
// panneau est une anomalie intéressante plutôt qu'un simple bout de
// territoire : c'est le seuil à partir duquel on parle de « panneau
// lointain » même s'il est resté dans la région.
const SEUIL_LOINTAIN_KM = 50;

// Au-delà, la liste des communes les plus fournies ne dit plus rien.
const COMMUNES_AFFICHEES = 5;

interface PanneauAnnee {
    panneauId: number;
    lat: number;
    lng: number;
    comment: string | null;
    createdAt: Date;
    auteur: string | null;
    imageId: number | null;
    types: { nom: string; points: number }[];
}

interface LigneSql {
    panneau_id: number;
    lat: number;
    lng: number;
    comment: string | null;
    createdAt: Date;
    auteur: string | null;
    image_id: number | null;
    type_nom: string | null;
    type_points: number | null;
}

/**
 * Tous les panneaux créés dans l'année, avec leur auteur, leur position,
 * leur première photo et les types de leur version courante.
 *
 * Une ligne par type : le regroupement se fait en JavaScript juste après,
 * ce qui évite un GROUP_CONCAT à démêler. La jointure sur les types est
 * externe, parce qu'un panneau peut n'en avoir aucun et doit quand même
 * compter dans le bilan.
 */
async function chargerPanneauxDeLAnnee(annee: number): Promise<PanneauAnnee[]> {
    const lignes: LigneSql[] = await withConnection((conn) => conn.query(`
        SELECT
            p.id                AS panneau_id,
            creation.lat        AS lat,
            creation.lng        AS lng,
            courante.comment    AS comment,
            creation.createdAt  AS createdAt,
            auteur.username     AS auteur,
            (SELECT MIN(i.id) FROM images i WHERE i.panneau_id = p.id) AS image_id,
            t.name              AS type_nom,
            t.points            AS type_points
        FROM panneaux p
        JOIN panneau_revisions creation ON creation.id = p.first_revision_id
        JOIN panneau_revisions courante ON courante.id = p.current_revision_id
        LEFT JOIN users auteur ON auteur.id = creation.editor_id
        LEFT JOIN panneau_revision_types rt ON rt.revision_id = p.current_revision_id
        LEFT JOIN panel_types t ON t.id = rt.type_id
        WHERE YEAR(creation.createdAt) = ?
        ORDER BY creation.createdAt
    `, [annee]));

    const parPanneau = new Map<number, PanneauAnnee>();
    for (const ligne of lignes) {
        const id = Number(ligne.panneau_id);
        let panneau = parPanneau.get(id);
        if (!panneau) {
            panneau = {
                panneauId: id,
                lat: Number(ligne.lat),
                lng: Number(ligne.lng),
                comment: ligne.comment,
                createdAt: new Date(ligne.createdAt),
                auteur: ligne.auteur,
                imageId: ligne.image_id === null ? null : Number(ligne.image_id),
                types: [],
            };
            parPanneau.set(id, panneau);
        }
        if (ligne.type_nom) {
            panneau.types.push({ nom: ligne.type_nom, points: Number(ligne.type_points) });
        }
    }

    return [...parPanneau.values()];
}

/** Les photos ajoutées et les objets déposés dans l'année, par cette personne. */
async function chargerPhotosEtObjets(username: string, annee: number): Promise<{ photos: number; objets: number }> {
    return withConnection(async (conn) => {
        // Les photos qui ont fait naître un panneau sont déjà comptées comme
        // panneaux : ne restent ici que celles ajoutées à un panneau qui
        // existait, le sien ou celui de quelqu'un d'autre.
        const photos = await conn.query(`
            SELECT COUNT(*) AS n
            FROM images i
            JOIN users u ON u.id = i.author_id
            WHERE u.username = ?
              AND YEAR(i.createdAt) = ?
              AND i.id <> (SELECT MIN(autre.id) FROM images autre WHERE autre.panneau_id = i.panneau_id)
        `, [username, annee]);

        const objets = await conn.query(`
            SELECT COUNT(*) AS n
            FROM galerie g
            JOIN users u ON u.id = g.author_id
            WHERE u.username = ? AND YEAR(g.createdAt) = ? AND g.hidden = false
        `, [username, annee]);

        return { photos: Number(photos[0]?.n ?? 0), objets: Number(objets[0]?.n ?? 0) };
    });
}

// Clé de jour en heure de Paris. `sv-SE` parce que c'est le seul format
// court qui sorte déjà en AAAA-MM-JJ, donc triable tel quel.
const formatJour = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });

const jourDe = (date: Date) => formatJour.format(date);

/** La plus longue suite de jours consécutifs présents dans l'ensemble. */
function plusLongueSerie(jours: Set<string>): number {
    const tries = [...jours].sort();
    let record = 0;
    let courante = 0;
    let veille: number | null = null;

    for (const jour of tries) {
        const [annee, mois, numero] = jour.split('-').map(Number);
        const absolu = Date.UTC(annee, mois - 1, numero) / 86_400_000;
        courante = veille !== null && absolu - veille === 1 ? courante + 1 : 1;
        veille = absolu;
        if (courante > record) record = courante;
    }

    return record;
}

/** Le barycentre d'un nuage de points, en moyennant simplement les coordonnées. */
function barycentre(points: { lat: number; lng: number }[]): { lat: number; lng: number } {
    const somme = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), { lat: 0, lng: 0 });
    return { lat: somme.lat / points.length, lng: somme.lng / points.length };
}

/**
 * Le panneau de quelqu'un d'autre le plus proche d'un des siens.
 *
 * Comparaison de tous les couples : avec cent cinquante panneaux à soi et
 * quinze cents dans l'année, cela fait deux cent mille distances, soit
 * quelques millisecondes. Un index spatial serait du zèle.
 */
function chercherVoisin(miens: PanneauAnnee[], autres: PanneauAnnee[]): RewindVoisin | undefined {
    let meilleur: RewindVoisin | undefined;

    for (const mien of miens) {
        for (const autre of autres) {
            if (!autre.auteur) continue;
            const distance = distanceMeters(mien.lat, mien.lng, autre.lat, autre.lng);
            if (meilleur && distance >= meilleur.distanceMetres) continue;
            meilleur = {
                distanceMetres: Math.round(distance),
                monPanneauId: mien.panneauId,
                sonPanneauId: autre.panneauId,
                sonPseudo: autre.auteur,
            };
        }
    }

    return meilleur;
}

/** La fiche d'un panneau telle qu'elle apparaît dans le bilan. */
function ficheDe(panneau: PanneauAnnee): RewindPanneau {
    const commune = communeDe(panneau.lat, panneau.lng);
    return {
        panneauId: panneau.panneauId,
        imageId: panneau.imageId ?? undefined,
        legende: panneau.comment || undefined,
        createdAt: panneau.createdAt.toISOString(),
        commune: commune?.nom,
    };
}

export async function construireRewind(username: string, annee: number): Promise<Rewind> {
    const tous = await chargerPanneauxDeLAnnee(annee);
    const { photos, objets } = await chargerPhotosEtObjets(username, annee);

    const miens = tous.filter((panneau) => panneau.auteur === username);
    const autres = tous.filter((panneau) => panneau.auteur !== username);

    // Le classement de l'année, recalculé sur les mêmes lignes que le reste
    // plutôt que lu dans le classement général : celui du site porte sur
    // toutes les années confondues, et n'aurait pas le même podium.
    const pointsParAuteur = new Map<string, number>();
    for (const panneau of tous) {
        if (!panneau.auteur) continue;
        const points = panneau.types.reduce((somme, type) => somme + type.points, 0);
        pointsParAuteur.set(panneau.auteur, (pointsParAuteur.get(panneau.auteur) ?? 0) + points);
    }
    const mesPoints = pointsParAuteur.get(username) ?? 0;
    // Ex æquo : même rang pour tout le monde, d'où le comptage de ceux qui
    // font strictement mieux plutôt que la position dans la liste triée.
    const rang = [...pointsParAuteur.values()].filter((points) => points > mesPoints).length + 1;

    // Rareté d'un type : combien d'autres personnes en ont attrapé un cette
    // année. C'est ce qui permet de dire « 4 personnes seulement ».
    const catcheursParType = new Map<string, Set<string>>();
    for (const panneau of tous) {
        if (!panneau.auteur) continue;
        for (const type of panneau.types) {
            const ensemble = catcheursParType.get(type.nom) ?? new Set<string>();
            ensemble.add(panneau.auteur);
            catcheursParType.set(type.nom, ensemble);
        }
    }

    const comptesParType = new Map<string, { nombre: number; points: number }>();
    for (const panneau of miens) {
        for (const type of panneau.types) {
            const compte = comptesParType.get(type.nom) ?? { nombre: 0, points: 0 };
            compte.nombre += 1;
            compte.points += type.points;
            comptesParType.set(type.nom, compte);
        }
    }
    const types: RewindType[] = [...comptesParType.entries()]
        .map(([nom, compte]) => ({
            nom,
            nombre: compte.nombre,
            points: compte.points,
            autresCatcheurs: Math.max(0, (catcheursParType.get(nom)?.size ?? 1) - 1),
        }))
        .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr'));

    // Le rythme. L'histogramme sort rempli de zéros même sans le moindre
    // panneau : le front trace ses barres sans avoir à combler les mois
    // manquants.
    const parMois = Array<number>(12).fill(0);
    const parJour = new Map<string, number>();

    for (const panneau of miens) {
        const jour = jourDe(panneau.createdAt);
        parMois[Number(jour.slice(5, 7)) - 1] += 1;
        parJour.set(jour, (parJour.get(jour) ?? 0) + 1);
    }

    const record = [...parJour.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

    // Chronologie : les panneaux arrivent déjà triés par date de création,
    // mais autant ne pas en dépendre pour les mesures qui en vivent.
    const chronologie = [...miens].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    let catchLePlusRapide: number | undefined;
    let kilometres = 0;
    for (let i = 1; i < chronologie.length; i++) {
        const precedent = chronologie[i - 1];
        const courant = chronologie[i];
        const secondes = Math.round((courant.createdAt.getTime() - precedent.createdAt.getTime()) / 1000);
        if (catchLePlusRapide === undefined || secondes < catchLePlusRapide) catchLePlusRapide = secondes;
        kilometres += distanceMeters(precedent.lat, precedent.lng, courant.lat, courant.lng) / 1000;
    }

    // Le panneau le plus lointain : hors région en priorité — c'est la perle
    // de la collection — puis le plus excentré, et seulement s'il l'est
    // franchement.
    let leplusLointain: Rewind['leplusLointain'];
    if (miens.length >= 2) {
        const candidats = miens
            .map((panneau) => {
                const reste = miens.filter((autre) => autre !== panneau);
                const centre = barycentre(reste);
                return {
                    panneau,
                    distancekm: distanceMeters(panneau.lat, panneau.lng, centre.lat, centre.lng) / 1000,
                    horsRegion: !dansAura(panneau.lat, panneau.lng),
                };
            })
            .sort((a, b) => Number(b.horsRegion) - Number(a.horsRegion) || b.distancekm - a.distancekm);

        const elu = candidats[0];
        if (elu.horsRegion || elu.distancekm >= SEUIL_LOINTAIN_KM) {
            leplusLointain = {
                ...ficheDe(elu.panneau),
                distancekm: elu.distancekm,
                horsRegion: elu.horsRegion,
            };
        }
    }

    // La géographie.
    const empireCalcule = calculerEmpire(miens.map((panneau) => [panneau.lat, panneau.lng] as [number, number]));
    const exclus = miens.filter((panneau) => !dansAura(panneau.lat, panneau.lng)).length;

    const comptesParCommune = new Map<string, number>();
    const departements = new Set<string>();
    for (const panneau of miens) {
        const commune = communeDe(panneau.lat, panneau.lng);
        if (!commune) continue;
        comptesParCommune.set(commune.nom, (comptesParCommune.get(commune.nom) ?? 0) + 1);
        departements.add(commune.departement);
    }
    const communesTop: RewindCommune[] = [...comptesParCommune.entries()]
        .map(([nom, nombre]) => ({ nom, nombre }))
        .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr'))
        .slice(0, COMMUNES_AFFICHEES);

    // Jours où un panneau a été attrapé — ni les photos ajoutées ni les
    // objets ne comptent ici. C'est aussi la base de la série : « quatre
    // jours d'affilée » parle de chasse, pas de visites sur le site.
    const joursActifs = new Set(miens.map((panneau) => jourDe(panneau.createdAt)));

    return {
        annee,
        username,
        panneaux: miens.length,
        photos,
        objets,
        points: mesPoints,
        rang,
        participants: pointsParAuteur.size,
        partDuTotal: tous.length > 0 ? miens.length / tous.length : 0,
        types,
        parMois,
        jourRecord: record ? { date: record[0], nombre: record[1] } : undefined,
        serie: plusLongueSerie(joursActifs),
        joursActifs: joursActifs.size,
        catchLePlusRapide,
        premier: chronologie[0] ? ficheDe(chronologie[0]) : undefined,
        dernier: chronologie.length > 1 ? ficheDe(chronologie[chronologie.length - 1]) : undefined,
        leplusLointain,
        empire: empireCalcule ? { ...empireCalcule, exclus } : undefined,
        communes: comptesParCommune.size,
        departements: [...departements].sort(),
        communesTop,
        kilometres,
        voisin: chercherVoisin(miens, autres),
    };
}
