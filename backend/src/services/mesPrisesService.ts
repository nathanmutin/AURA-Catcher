import { withConnection } from '../db';
import { MaPrise } from '../types';

/**
 * L'historique de chasse d'une personne : ce qu'elle a attrapé, du plus
 * récent au plus ancien.
 *
 * Les photos portent déjà leur auteur (images.author_id, galerie.author_id),
 * renseigné aux deux endroits où une photo entre. L'historique est donc une
 * simple union, sans table ni colonne supplémentaire.
 *
 * Les corrections sans photo (déplacer un panneau, changer son type) n'y
 * figurent pas : il n'y aurait rien à montrer.
 */

// Au-delà, on ne charge plus : personne ne fait défiler deux cents photos,
// et la page du compte n'est pas une archive.
const LIMITE = 200;

interface ImageRow {
    id: number;
    panneau_id: number;
    createdAt: Date;
    comment: string | null;
    premiere: number;
}

interface GalerieRow {
    id: number;
    caption: string | null;
    createdAt: Date;
}

export async function listMesPrises(username: string): Promise<MaPrise[]> {
    return withConnection(async (conn) => {
        // « premiere » distingue la photo née avec le panneau de celles
        // ajoutées ensuite — même critère que le flux RSS.
        const imageRows: ImageRow[] = await conn.query(`
            SELECT i.id, i.panneau_id, i.createdAt, cur.comment,
                   i.id = (SELECT MIN(id) FROM images WHERE panneau_id = i.panneau_id) AS premiere
            FROM images i
            JOIN users u ON u.id = i.author_id
            JOIN panneaux p ON p.id = i.panneau_id
            JOIN panneau_revisions cur ON cur.id = p.current_revision_id
            WHERE u.username = ?
            ORDER BY i.createdAt DESC
            LIMIT ?
        `, [username, LIMITE]);

        const galerieRows: GalerieRow[] = await conn.query(`
            SELECT g.id, g.caption, g.createdAt
            FROM galerie g
            JOIN users u ON u.id = g.author_id
            WHERE u.username = ? AND g.hidden = false
            ORDER BY g.createdAt DESC
            LIMIT ?
        `, [username, LIMITE]);

        const prises: MaPrise[] = [
            ...imageRows.map((row): MaPrise => ({
                type: Number(row.premiere) === 1 ? 'panneau' : 'photo',
                id: Number(row.id),
                panneauId: Number(row.panneau_id),
                legende: row.comment || undefined,
                createdAt: new Date(row.createdAt).toISOString(),
            })),
            ...galerieRows.map((row): MaPrise => ({
                type: 'objet',
                id: Number(row.id),
                legende: row.caption || undefined,
                createdAt: new Date(row.createdAt).toISOString(),
            })),
        ];

        prises.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return prises.slice(0, LIMITE);
    });
}
