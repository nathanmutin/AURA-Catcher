import type { jsPDF as JsPdfDoc } from 'jspdf';
import type { Lettre } from './lettre';

/**
 * La mise en page de la lettre, en A4.
 *
 * jsPDF est chargé à la demande : la bibliothèque pèse plus lourd que le
 * reste de la page, et seule une poignée de visiteurs ira jusqu'au
 * téléchargement.
 */

// Tout en millimètres, comme le papier.
//
// Ces valeurs sont serrées à dessein : avec les quatre demandes cochées, la
// lettre doit tenir sur une seule page. Une signature seule au dos se lit
// comme une négligence, et une feuille de plus coûte un timbre plus cher.
const PAGE_HAUTEUR = 297;
const MARGE_GAUCHE = 25;
const MARGE_DROITE = 25;
const MARGE_HAUTE = 22;
const MARGE_BASSE = 18;
const LARGEUR_TEXTE = 210 - MARGE_GAUCHE - MARGE_DROITE;
const BORD_DROIT = 210 - MARGE_DROITE;

const CORPS = 10.5;
const INTERLIGNE = 4.7;
const INTERLIGNE_ADRESSE = 4.4;
// Place laissée au stylo, entre la formule de politesse et le nom.
const ESPACE_SIGNATURE = 16;

/**
 * Dessine la lettre et rend le document, sans le livrer : séparer les deux
 * permet de vérifier la mise en page ailleurs que dans un navigateur.
 */
export async function construireLettre(lettre: Lettre): Promise<JsPdfDoc> {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });

    doc.setProperties({
        title: 'Demande de communication de documents administratifs',
        subject: 'Panneaux de la Région Auvergne-Rhône-Alpes',
        creator: 'AURA Catcher',
    });

    let y = MARGE_HAUTE;

    // Une lettre d'une page suffit, mais rien ne garantit qu'une adresse ou
    // une liste longue tienne : mieux vaut déborder sur une page suivante
    // que d'écrire par-dessus le bas de page.
    const placePour = (hauteur: number) => {
        if (y + hauteur > PAGE_HAUTEUR - MARGE_BASSE) {
            doc.addPage();
            y = MARGE_HAUTE;
        }
    };

    const ligne = (texte: string, x: number, interligne = INTERLIGNE, align?: 'right') => {
        placePour(interligne);
        doc.text(texte, x, y, align ? { align } : undefined);
        y += interligne;
    };

    const paragraphe = (texte: string, x = MARGE_GAUCHE, largeur = LARGEUR_TEXTE, interligne = INTERLIGNE) => {
        doc.splitTextToSize(texte, largeur).forEach((l: string) => ligne(l, x, interligne));
    };

    // Expéditeur, en haut à gauche.
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    lettre.expediteur.forEach((l) => paragraphe(l, MARGE_GAUCHE, 80, INTERLIGNE_ADRESSE));

    // Destinataire, en vis-à-vis à droite.
    y += 9;
    doc.setFontSize(CORPS);
    lettre.destinataire.forEach((l) => paragraphe(l, 110, 75, INTERLIGNE_ADRESSE));

    y += 8;
    ligne(lettre.lieuDate, BORD_DROIT, INTERLIGNE, 'right');

    y += 10;
    doc.setFont('helvetica', 'bold');
    paragraphe(lettre.objet);
    doc.setFont('helvetica', 'normal');

    y += 6;
    ligne(lettre.ouverture, MARGE_GAUCHE);

    y += 3;
    paragraphe(lettre.introduction);

    // Les documents demandés, en liste à tirets avec retrait pendant.
    y += 2.5;
    lettre.puces.forEach((puce) => {
        const lignes: string[] = doc.splitTextToSize(puce, LARGEUR_TEXTE - 8);
        lignes.forEach((l, index) => {
            placePour(INTERLIGNE);
            if (index === 0) doc.text('—', MARGE_GAUCHE + 2, y);
            doc.text(l, MARGE_GAUCHE + 8, y);
            y += INTERLIGNE;
        });
        y += 1.2;
    });

    y += 1.5;
    lettre.paragraphes.forEach((texte) => {
        paragraphe(texte);
        y += 3.2;
    });

    y += 1.5;
    paragraphe(lettre.politesse);

    placePour(ESPACE_SIGNATURE + INTERLIGNE);
    y += ESPACE_SIGNATURE;
    ligne(lettre.signature, BORD_DROIT, INTERLIGNE, 'right');

    return doc;
}

export async function telechargerLettre(lettre: Lettre, nomFichier: string): Promise<void> {
    const doc = await construireLettre(lettre);
    doc.save(nomFichier);
}
