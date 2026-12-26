import React from 'react';
import './Histogramme.css';

interface Props {
    valeurs: number[];
    // Une étiquette par valeur. Celles qui sont vides laissent la barre sans
    // légende, pour n'écrire qu'une heure sur trois sans désaligner les
    // vingt-quatre barres.
    etiquettes: string[];
    // Décrit l'ensemble pour qui n'a que le lecteur d'écran : les barres
    // elles-mêmes sont purement décoratives.
    resume: string;
}

/**
 * Un diagramme en barres, en CSS pur.
 *
 * Pas de librairie de graphiques pour trois histogrammes : le poids
 * n'aurait aucun rapport avec le service rendu, et une barre est un div
 * dont on règle la hauteur.
 *
 * La barre la plus haute vaut toujours 100 % : ce qui se lit ici, c'est la
 * forme du rythme, pas une valeur absolue — celle-ci est écrite en toutes
 * lettres dans le texte de la carte.
 */
const Histogramme: React.FC<Props> = ({ valeurs, etiquettes, resume }) => {
    const maximum = Math.max(...valeurs, 1);

    return (
        <div className="histogramme" role="img" aria-label={resume}>
            {valeurs.map((valeur, index) => (
                <div className="histogramme-colonne" key={index}>
                    <div className="histogramme-piste">
                        <div
                            className={`histogramme-barre${valeur === maximum && valeur > 0 ? ' histogramme-barre-max' : ''}`}
                            style={{ height: `${(valeur / maximum) * 100}%` }}
                        >
                            {valeur > 0 && <span className="histogramme-valeur">{valeur}</span>}
                        </div>
                    </div>
                    <span className="histogramme-etiquette">{etiquettes[index]}</span>
                </div>
            ))}
        </div>
    );
};

export default Histogramme;
