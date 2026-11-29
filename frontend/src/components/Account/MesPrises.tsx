import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { MaPrise } from '@shared/types';
import { fetchMesPrises, photoUrl, galeriePhotoUrl } from '../../api/client';
import { formatFullDate, formatShortDate } from '../../utils/dates';
import PhotoViewer from '../Photos/PhotoViewer';
import './MesPrises.css';

const PAGE = 24;

// La vignette d'une prise ne vient pas de la même route selon son type.
const vignette = (prise: MaPrise, taille: 'small' | 'medium') => (
    prise.type === 'objet' ? galeriePhotoUrl(prise.id, taille) : photoUrl(prise.id, taille)
);

// Zéro prend le singulier en français : « 0 panneau créé ».
const pluriel = (n: number, singulier: string, pluriels: string) => (n > 1 ? pluriels : singulier);

const LIBELLES: Record<MaPrise['type'], string> = {
    panneau: 'Panneau',
    photo: 'Photo ajoutée',
    objet: 'Objet',
};

/**
 * Ce que la personne connectée a attrapé, du plus récent au plus ancien.
 *
 * Visible seulement par elle : la route ne prend pas de pseudo et refuse un
 * appareil non vérifié. C'est le choix assumé de ne pas construire de
 * profils publics — des photos géolocalisées rassemblées sous un nom, ce
 * serait un journal de déplacements consultable par tous.
 */
const MesPrises: React.FC = () => {
    const [visibles, setVisibles] = useState(PAGE);
    const [ouverte, setOuverte] = useState<number | null>(null);

    const { data: prises = [], isLoading, isError } = useQuery({
        queryKey: ['mes-prises'],
        queryFn: fetchMesPrises,
    });

    if (isLoading) return <p className="prises-vide">Chargement...</p>;
    if (isError) return <p className="prises-vide">Impossible de charger vos prises pour l'instant.</p>;

    if (prises.length === 0) {
        return (
            <p className="prises-vide">
                Rien encore à votre nom. <Link to="/?ajouter=1">Attrapez un premier panneau</Link> et il
                apparaîtra ici.
            </p>
        );
    }

    const compte = (type: MaPrise['type']) => prises.filter((prise) => prise.type === type).length;
    const now = new Date();
    const prise = ouverte !== null ? prises[ouverte] : null;

    return (
        <>
            <ul className="prises-compteurs">
                <li><strong>{compte('panneau')}</strong> {pluriel(compte('panneau'), 'panneau créé', 'panneaux créés')}</li>
                <li><strong>{compte('photo')}</strong> {pluriel(compte('photo'), 'photo ajoutée', 'photos ajoutées')}</li>
                <li><strong>{compte('objet')}</strong> {pluriel(compte('objet'), 'objet', 'objets')}</li>
            </ul>

            <ul className="prises-grille">
                {prises.slice(0, visibles).map((item, index) => (
                    <li key={`${item.type}-${item.id}`}>
                        <button type="button" className="prise" onClick={() => setOuverte(index)}>
                            <img src={vignette(item, 'small')} alt="" loading="lazy" />
                            <span className="prise-infos">
                                <span className="prise-type">{LIBELLES[item.type]}</span>
                                <time dateTime={item.createdAt} title={formatFullDate(item.createdAt)}>
                                    {formatShortDate(item.createdAt, now)}
                                </time>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>

            {visibles < prises.length && (
                <button type="button" className="btn-secondary prises-plus" onClick={() => setVisibles((v) => v + PAGE)}>
                    Voir plus
                </button>
            )}

            {prise && (
                <PhotoViewer
                    src={vignette(prise, 'medium')}
                    alt={prise.legende ?? LIBELLES[prise.type]}
                    hasPrevious={ouverte !== null && ouverte > 0}
                    hasNext={ouverte !== null && ouverte < prises.length - 1}
                    onPrevious={() => setOuverte((i) => (i ?? 0) - 1)}
                    onNext={() => setOuverte((i) => (i ?? 0) + 1)}
                    onClose={() => setOuverte(null)}
                >
                    <p className="photo-viewer-legende">
                        {prise.legende || <span className="photo-viewer-sanslegende">Sans légende</span>}
                    </p>
                    <p className="photo-viewer-meta">
                        {LIBELLES[prise.type]} · {formatFullDate(prise.createdAt)}
                        {' · '}
                        <Link to={prise.panneauId ? `/?panneauId=${prise.panneauId}` : `/galerie?photo=${prise.id}`}>
                            {prise.panneauId ? 'Voir sur la carte' : 'Voir dans la galerie'}
                        </Link>
                    </p>
                </PhotoViewer>
            )}
        </>
    );
};

export default MesPrises;
