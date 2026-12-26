import sharp from 'sharp';
import { escapeHtml } from './htmlEscape';
import { SHARE_IMAGE_HEIGHT, SHARE_IMAGE_WIDTH } from './imageUtils';
import { contourDessin } from './geoRegion';
import { Rewind, RewindEmpire } from './types';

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

/**
 * Largeur approchée d'un texte en DejaVu Sans Bold, exprimée en cadratins.
 *
 * Quatre classes de caractères suffisent : il ne s'agit pas de composer,
 * mais de savoir si une ligne va déborder. L'estimation est volontairement
 * un peu large, pour se tromper du côté prudent.
 */
function largeurEnEm(texte: string): number {
    let total = 0;
    for (const caractere of texte) {
        if (/[MWmw@%]/.test(caractere)) total += 0.98;
        else if (/[IiJjlft.,:;!'|()[\]]/.test(caractere)) total += 0.38;
        else if (/[A-Z0-9]/.test(caractere)) total += 0.72;
        else total += 0.64;
    }
    return total;
}

/**
 * Le pseudo tel qu'il tiendra sur la ligne, avec la taille à lui donner.
 *
 * Un pseudo va jusqu'à cent caractères (`MAX_AUTHOR_LENGTH`). Écrit en
 * 54 pixels gras, il traverserait la fiche de part en part, la carte
 * comprise — et un pseudo fait exprès de W y arriverait en douze. La ligne
 * rétrécit donc jusqu'à 34 pixels pour le faire entrer, et on ne coupe que
 * si même là il déborde.
 *
 * Aucun pseudo existant ne dépasse dix caractères : tout ceci ne sert qu'à
 * garantir qu'aucun ne puisse abîmer une image qui sera partagée.
 */
const PSEUDO_BUDGET = 640;
const PSEUDO_TAILLE_MAX = 54;
const PSEUDO_TAILLE_MIN = 34;

function pseudoTenable(pseudo: string): { texte: string; taille: number } {
    const naturelle = largeurEnEm(pseudo) * PSEUDO_TAILLE_MAX;
    if (naturelle <= PSEUDO_BUDGET) return { texte: pseudo, taille: PSEUDO_TAILLE_MAX };

    const taille = Math.max(PSEUDO_TAILLE_MIN, (PSEUDO_BUDGET / naturelle) * PSEUDO_TAILLE_MAX);
    const budgetEm = PSEUDO_BUDGET / taille;
    if (largeurEnEm(pseudo) <= budgetEm) return { texte: pseudo, taille };

    // Toujours trop long à la taille plancher : on coupe au dernier
    // caractère qui tient, points de suspension compris.
    let coupe = '';
    for (const caractere of pseudo) {
        if (largeurEnEm(coupe + caractere) + largeurEnEm('\u2026') > budgetEm) break;
        coupe += caractere;
    }
    return { texte: `${coupe.trimEnd()}\u2026`, taille };
}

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

/**
 * Le coin en haut à droite, que le bloc de texte laisse libre.
 *
 * Il s'arrête au-dessus de la ligne de signature, qui est la plus longue du
 * bloc et doit pouvoir courir sur toute la largeur. Son bord droit est
 * celui du trait de séparation, pour que la fiche ait une seule marge.
 */
const CARTE = { x: 735, y: 40, largeur: 385, hauteur: 290 };

// Comme sur la carte du site : les longitudes resserrées par le cosinus de
// la latitude moyenne de la région, sans quoi Auvergne-Rhône-Alpes
// paraîtrait étirée d'un tiers en largeur.
const K = Math.cos((45.5 * Math.PI) / 180);

/**
 * Le rayon d'une pastille, qui diminue à mesure qu'il y en a.
 *
 * Le dessin fait quatre cents pixels de large sur une fiche qu'on regarde
 * en vignette dans une conversation : à rayon fixe, il faut choisir entre
 * deux prises invisibles et quatre cents prises fondues en une seule tache.
 * À cinq pastilles on les veut grosses, à quatre cents on veut lire la
 * densité — le logarithme fait le trajet entre les deux sans marche.
 */
function rayonPastille(nombre: number): number {
    return Math.max(2.4, 5.2 - 0.95 * Math.log10(Math.max(1, nombre)));
}

/**
 * La carte de l'empire, en petit : la silhouette de la région, la part
 * couverte, l'enveloppe et un point par panneau.
 *
 * La même figure que sur la page du bilan, aux mêmes couches et dans le
 * même ordre, mais retournée pour un fond bleu : la région y est un
 * fantôme blanc, et l'emprise la seule surface franche. Ce que la fiche
 * doit donner à lire d'un coup d'oeil, c'est le rapport entre les deux.
 *
 * L'enclave des papes n'y est pas. Elle fait 127 km² sur 70 000, soit un
 * demi-pixel à cette taille : la dessiner ne produirait qu'une poussière.
 * Elle reste déduite de l'aire, donc du pourcentage affiché à côté.
 */
function construireCarte(empire: RewindEmpire): string {
    // contourDessin() parle en (lng, lat), comme le GeoJSON dont il sort ;
    // tout le reste du bilan parle en (lat, lng).
    const contour: [number, number][] = contourDessin().map(([lng, lat]) => [lat, lng]);
    const aEnveloppe = empire.enveloppe.length >= 3;

    // Le cadrage englobe la région *et* ce qui en déborde : l'enveloppe de
    // quelqu'un qui descend jusqu'à la frontière italienne sort du contour,
    // et la rogner au bord donnerait un trait franc qu'on prendrait pour la
    // limite de son territoire.
    const tout = [...contour, ...empire.points, ...empire.enveloppe];
    const lats = tout.map(([lat]) => lat);
    const lngs = tout.map(([, lng]) => lng);
    const ouest = Math.min(...lngs) * K;
    const est = Math.max(...lngs) * K;
    const sud = Math.min(...lats);
    const nord = Math.max(...lats);

    // Au plus juste dans la boîte, puis centré dedans : le rapport de la
    // figure change selon que l'enveloppe déborde ou non, la boîte non.
    const echelle = Math.min(CARTE.largeur / (est - ouest), CARTE.hauteur / (nord - sud));
    const decalageX = CARTE.x + (CARTE.largeur - (est - ouest) * echelle) / 2;
    const decalageY = CARTE.y + (CARTE.hauteur - (nord - sud) * echelle) / 2;

    // La latitude croît vers le nord, l'axe des ordonnées d'un SVG vers le
    // bas : d'où la soustraction, qui remet le nord en haut.
    const versXY = ([lat, lng]: [number, number]): [number, number] => [
        (lng * K - ouest) * echelle + decalageX,
        (nord - lat) * echelle + decalageY,
    ];

    const enPoints = (positions: [number, number][]) => positions
        .map(versXY)
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');

    const polygones = [`<polygon class="silhouette" points="${enPoints(contour)}" />`];
    if (aEnveloppe) {
        polygones.push(`<polygon class="emprise" points="${enPoints(empire.emprise)}" />`);
        polygones.push(`<polygon class="enveloppe" points="${enPoints(empire.enveloppe)}" />`);
    }

    // Tout point de la région est dans l'enveloppe, donc dans l'emprise :
    // les pastilles tombent sur du blanc dès qu'il y en a une, et le liseré
    // s'y confond. Il est là pour le cas contraire — moins de trois prises
    // distinctes, pas d'emprise, des points posés sur la seule silhouette,
    // où sans lui ils passeraient inaperçus.
    const rayon = rayonPastille(empire.points.length).toFixed(2);
    const pastilles = empire.points
        .map(versXY)
        .map(([x, y]) => `<circle class="prise" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rayon}" />`)
        .join('\n    ');

    return `  <g>
    ${polygones.join('\n    ')}
    ${pastilles}
  </g>`;
}

function construireSvg(rewind: Rewind): string {
    const chiffres = chiffresCles(rewind);
    const pseudo = pseudoTenable(rewind.username);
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
    /* Pas de font-size ici : il est posé en attribut sur la balise, parce
       qu'il dépend de la longueur du pseudo. Une règle CSS l'emporterait
       sur l'attribut, et la ligne reprendrait sa taille pleine. */
    .pseudo { font-weight: bold; }
    .chiffre { font-size: 62px; font-weight: bold; text-anchor: middle; }
    .legende { font-size: 25px; opacity: 0.8; text-anchor: middle; }
    .signature { font-size: 27px; opacity: 0.9; }
    .pied { font-size: 24px; opacity: 0.7; }

    /* La région : un fantôme, qui donne l'étalon sans tirer l'oeil. C'est
       le dénominateur du pourcentage affiché juste en dessous. */
    .silhouette { fill: #ffffff; fill-opacity: 0.16; stroke: #ffffff; stroke-opacity: 0.4;
                  stroke-width: 1.5; stroke-linejoin: round; }
    /* La part réellement couverte : la seule surface franche du dessin. Le
       rapport des deux se lit à l'oeil, sans croire le chiffre sur parole. */
    .emprise { fill: #ffffff; fill-opacity: 0.62; stroke: #ffffff; stroke-opacity: 0.95;
               stroke-width: 2; stroke-linejoin: round; }
    /* L'enveloppe entière, qui peut sortir de la région. Pointillés et pas
       de remplissage : elle explique la forme de l'emprise sans prétendre
       être, elle aussi, du territoire couvert. */
    .enveloppe { fill: none; stroke: #ffffff; stroke-opacity: 0.45; stroke-width: 2;
                 stroke-dasharray: 7 6; stroke-linejoin: round; }
    .prise { fill: #053a66; stroke: #ffffff; stroke-opacity: 0.85; stroke-width: 1.1; }
  </style>

  <rect width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}" fill="url(#fond)" />
${rewind.empire ? construireCarte(rewind.empire) : ''}

  <text x="80" y="100" class="marque">AURA CATCHER REWIND</text>
  <text x="80" y="248" class="annee">${rewind.annee}</text>
  <text x="80" y="318" class="pseudo" font-size="${pseudo.taille.toFixed(1)}">${texte(pseudo.texte)}</text>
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
