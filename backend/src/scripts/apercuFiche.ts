import 'dotenv/config';
import fs from 'fs';
import { construireRewind } from '../services/rewindService';
import { renderRewindCard } from '../rewindCard';

/**
 * Rend la fiche de partage d'un pseudo dans un fichier, pour la regarder.
 *
 *   npx ts-node src/scripts/apercuFiche.ts <pseudo> <annee> <sortie.jpg>
 *
 * Utilitaire de mise au point : la fiche est une image produite par sharp,
 * et le seul moyen honnête de juger d'une mise en page est de la voir.
 */
async function principal(): Promise<void> {
    const [pseudo, annee, sortie] = process.argv.slice(2);
    if (!pseudo || !annee || !sortie) {
        throw new Error('usage : apercuFiche.ts <pseudo> <annee> <sortie.jpg>');
    }

    const rewind = await construireRewind(pseudo, Number(annee));
    fs.writeFileSync(sortie, await renderRewindCard(rewind));

    const empire = rewind.empire;
    console.log(`${sortie} — ${rewind.panneaux} panneaux, ${rewind.communes} communes`);
    console.log(empire
        ? `empire : ${empire.points.length} points, enveloppe ${empire.enveloppe.length} sommets, `
          + `emprise ${empire.emprise.length} sommets, ${(empire.partRegion * 100).toFixed(2)} %`
        : 'empire : aucun (pas un seul panneau dans la région)');
}

principal().then(() => process.exit(0), (erreur) => {
    console.error(erreur);
    process.exit(1);
});
