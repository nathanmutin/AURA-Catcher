/**
 * Le texte de la lettre de demande de documents administratifs.
 *
 * Séparé du formulaire et du PDF : la lettre est une donnée, pas une mise en
 * page. Elle est fabriquée entièrement dans le navigateur, et les
 * coordonnées saisies ne sont envoyées nulle part.
 *
 * Les articles cités ont été vérifiés sur Légifrance (versions en vigueur au
 * 29 novembre 2026) — un mauvais numéro dans un courrier adressé à une
 * administration suffirait à le décrédibiliser :
 *   L. 300-1 et s. : droit d'accès aux documents administratifs
 *   L. 300-4       : mise à disposition en standard ouvert et réutilisable
 *   L. 311-2       : transmission de la demande à l'administration qui détient
 *   R. 311-12/13   : silence d'un mois = refus
 *   R. 311-15      : deux mois pour saisir la CADA après ce refus
 */

// Adresse du siège, à l'Hôtel de Région de Lyon Confluence.
export const DESTINATAIRE = [
    'Conseil Régional Auvergne-Rhône-Alpes',
    "À l'attention de la personne responsable",
    "de l'accès aux documents administratifs",
    '101 Cours Charlemagne',
    'CS 20033',
    '69269 LYON CEDEX 02',
];

// Les trois demandes, toujours toutes les trois : rien à cocher, donc rien
// à oublier de cocher. Sans ponctuation finale, c'est la lettre qui pose les
// points-virgules et le point.
const DOCUMENTS = [
    "les factures relatives à l'achat, à la fabrication et à la pose de ces panneaux depuis 2016, ainsi que les montants effectivement payés",
    "les pièces des marchés publics correspondants : avis d'appel d'offres, cahier des clauses techniques particulières, actes d'engagement et leurs annexes",
    'le nombre de panneaux commandés et effectivement installés, ainsi que leur répartition par département et par commune',
];

export interface LettreData {
    nom: string;
    adresse: string;
    codePostal: string;
    ville: string;
    courriel: string;
    reponseElectronique: boolean;
    date: Date;
}

export interface Lettre {
    expediteur: string[];
    destinataire: string[];
    lieuDate: string;
    objet: string;
    ouverture: string;
    introduction: string;
    puces: string[];
    paragraphes: string[];
    politesse: string;
    signature: string;
}

const formatDate = (date: Date) => new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
}).format(date);

export function buildLettre(data: LettreData): Lettre {
    const expediteur = [
        data.nom,
        data.adresse,
        `${data.codePostal} ${data.ville}`.trim(),
        ...(data.courriel ? [data.courriel] : []),
    ].filter(Boolean);

    const puces = DOCUMENTS.map((phrase, index) => (
        `${phrase}${index === DOCUMENTS.length - 1 ? '.' : ' ;'}`
    ));

    const reception = data.reponseElectronique
        ? `Conformément à l'article L. 300-4 du même code, je souhaite recevoir ces documents sous forme électronique, dans un standard ouvert et aisément réutilisable, à l'adresse suivante : ${data.courriel}.`
        : "Je souhaite recevoir ces documents par voie postale, à l'adresse indiquée ci-dessus, et m'engage à régler les frais de reproduction et d'envoi dans les limites prévues par la réglementation.";

    return {
        expediteur,
        destinataire: DESTINATAIRE,
        lieuDate: `${data.ville}, le ${formatDate(data.date)}`,
        objet: 'Objet : demande de communication de documents administratifs',
        ouverture: 'Madame, Monsieur,',
        introduction: "En application du livre III du code des relations entre le public et l'administration (articles L. 300-1 et suivants), je vous prie de bien vouloir me communiquer les documents suivants, relatifs aux panneaux de signalisation portant le logo de la Région Auvergne-Rhône-Alpes, notamment ceux portant les mentions « La Région aide ses communes » et « La Région aide ses lycées » :",
        puces,
        paragraphes: [
            reception,
            "Si votre service n'était pas celui qui détient ces documents, je vous remercie de bien vouloir transmettre ma demande à l'administration compétente et de m'en aviser, en application de l'article L. 311-2 du même code.",
            "Je vous rappelle que le silence gardé pendant plus d'un mois à compter de la réception de la présente demande vaut décision de refus (articles R. 311-12 et R. 311-13), et ouvre un délai de deux mois pour saisir la Commission d'accès aux documents administratifs (article R. 311-15).",
        ],
        politesse: "Je vous prie d'agréer, Madame, Monsieur, l'expression de ma considération distinguée.",
        signature: data.nom,
    };
}
