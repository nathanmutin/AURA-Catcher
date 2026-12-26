import sharp from 'sharp';
import { escapeHtml } from './htmlEscape';
import { SHARE_IMAGE_HEIGHT, SHARE_IMAGE_WIDTH } from './imageUtils';
import { Rewind } from './types';

/**
 * La fiche de partage du Rewind : une image que la personne enregistre ou
 * envoie elle-même.
 *
 * Volontairement une image, et pas une page à l'adresse publique. Le bilan
 * est réservé aux comptes enregistrés, et ouvrir une adresse
 * /rewind/2026/<pseudo> que n'importe qui pourrait deviner reviendrait à
 * publier le journal de chasse de chacun — c'est précisément ce que « Mes
 * prises » évite déjà. En fabriquant un fichier, on laisse à son
 * propriétaire le choix de le montrer, et à qui.
 *
 * L'image est produite à partir d'un SVG puis aplatie par sharp, comme les
 * aperçus de panneaux : même dimension 1 200 × 630, donc utilisable telle
 * quelle comme grande vignette si elle est envoyée dans une messagerie.
 */

// Les polices de l'image sont celles du conteneur, pas celles du
// navigateur : sharp rend le texte du SVG avec fontconfig, et l'image
// node:alpine n'embarque aucune police. Le Dockerfile installe DejaVu, d'où
// cette pile — la dernière valeur n'est là que pour un poste de
// développement qui n'aurait pas DejaVu.
const POLICE = "'DejaVu Sans', 'Liberation Sans', sans-serif";

const nombreFr = (valeur: number) => new Intl.NumberFormat('fr-FR').format(valeur);

/** Les quatre chiffres mis en avant, choisis pour se passer d'explication. */
function chiffresCles(rewind: Rewind): { valeur: string; legende: string }[] {
    const chiffres = [
        { valeur: nombreFr(rewind.panneaux), legende: rewind.panneaux > 1 ? 'panneaux' : 'panneau' },
        { valeur: nombreFr(rewind.communes), legende: rewind.communes > 1 ? 'communes' : 'commune' },
    ];

    // Seulement quand l'enveloppe existe : sans trois positions distinctes
    // la part vaut zéro, et « 0,0 % de la région » sur une fiche qu'on
    // partage serait un mauvais résumé d'une bonne année.
    if (rewind.empire && rewind.empire.enveloppe.length >= 3) {
        chiffres.push({
            valeur: `${(rewind.empire.partRegion * 100).toFixed(1).replace('.', ',')} %`,
            legende: 'de la région',
        });
    }

    chiffres.push({ valeur: `#${rewind.rang}`, legende: `sur ${rewind.participants} catcheurs` });

    return chiffres;
}

/**
 * La ligne de caractère, sous les chiffres : ce qui distingue cette
 * personne-là des autres. On prend la première qui s'applique, de la plus
 * singulière à la plus banale, pour qu'une fiche ne répète pas ce que les
 * chiffres disent déjà.
 */
function signature(rewind: Rewind): string {
    const principal = rewind.types[0];

    if (rewind.leplusLointain?.horsRegion) {
        return 'A rapporté un panneau de l\u2019autre bout du monde';
    }
    if (principal && principal.autresCatcheurs <= 3 && principal.nombre >= 10) {
        return `Spécialiste du type « ${principal.nom} »`;
    }
    if (rewind.jourRecord && rewind.jourRecord.nombre >= 20) {
        return `Record : ${nombreFr(rewind.jourRecord.nombre)} panneaux en une seule journée`;
    }
    if (principal) {
        return `Surtout des panneaux « ${principal.nom} »`;
    }
    return 'Première année de chasse';
}

function construireSvg(rewind: Rewind): string {
    const chiffres = chiffresCles(rewind);
    const texte = (valeur: string) => escapeHtml(valeur);

    // Les quatre blocs de chiffres sont posés à pas régulier plutôt que
    // centrés individuellement : une colonne par chiffre, texte centré
    // dedans, ce qui garde l'alignement quelle que soit la longueur.
    const largeurColonne = (SHARE_IMAGE_WIDTH - 160) / chiffres.length;
    const blocs = chiffres.map((chiffre, index) => {
        const centre = 80 + largeurColonne * (index + 0.5);
        return `
    <text x="${centre.toFixed(0)}" y="492" class="chiffre">${texte(chiffre.valeur)}</text>
    <text x="${centre.toFixed(0)}" y="535" class="legende">${texte(chiffre.legende)}</text>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}" viewBox="0 0 ${SHARE_IMAGE_WIDTH} ${SHARE_IMAGE_HEIGHT}">
  <defs>
    <linearGradient id="fond" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0056b3" />
      <stop offset="100%" stop-color="#008ecf" />
    </linearGradient>
  </defs>
  <style>
    text { font-family: ${POLICE}; fill: #ffffff; }
    .marque { font-size: 30px; font-weight: bold; letter-spacing: 6px; opacity: 0.75; }
    .annee { font-size: 150px; font-weight: bold; letter-spacing: -2px; }
    .pseudo { font-size: 54px; font-weight: bold; }
    .chiffre { font-size: 62px; font-weight: bold; text-anchor: middle; }
    .legende { font-size: 25px; opacity: 0.8; text-anchor: middle; }
    .signature { font-size: 27px; opacity: 0.9; }
    .pied { font-size: 24px; opacity: 0.7; }
  </style>

  <rect width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}" fill="url(#fond)" />

  <text x="80" y="100" class="marque">AURA CATCHER REWIND</text>
  <text x="80" y="248" class="annee">${rewind.annee}</text>
  <text x="80" y="318" class="pseudo">${texte(rewind.username)}</text>
  <text x="80" y="364" class="signature">${texte(signature(rewind))}</text>

  <line x1="80" y1="412" x2="${SHARE_IMAGE_WIDTH - 80}" y2="412" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2" />
${blocs}

  <text x="80" y="600" class="pied">aura.nitum.fr</text>
</svg>`;
}

export async function renderRewindCard(rewind: Rewind): Promise<Buffer> {
    return sharp(Buffer.from(construireSvg(rewind)))
        .jpeg({ quality: 88 })
        .toBuffer();
}
