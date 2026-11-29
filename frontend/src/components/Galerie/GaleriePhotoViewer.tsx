import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Share2, User } from 'lucide-react';
import type { GaleriePhoto } from '@shared/types';
import { galeriePhotoUrl, updateGalerieCaption } from '../../api/client';
import { ApiError } from '../../api/apiClient';
import { useDefaultAuthor } from '../PanelForm/AuthorField';
import { formatFullDate } from '../../utils/dates';
import PhotoViewer from '../Photos/PhotoViewer';
import './Galerie.css';

interface Props {
    photo: GaleriePhoto;
    hasPrevious: boolean;
    hasNext: boolean;
    onPrevious: () => void;
    onNext: () => void;
    onClose: () => void;
}

/**
 * La photo en grand, avec sa légende modifiable sur place.
 *
 * La légende est le seul champ modifiable de la galerie, et elle l'est par tout le
 * monde, comme la description d'un panneau. Sans historique : seul le
 * journal du serveur garde la trace de qui l'a changée.
 */
const GaleriePhotoViewer: React.FC<Props> = ({ photo, hasPrevious, hasNext, onPrevious, onNext, onClose }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [copied, setCopied] = useState(false);

    const queryClient = useQueryClient();
    const author = useDefaultAuthor();

    // Changer de photo referme l'édition en cours : la légende affichée doit
    // toujours être celle de la photo qu'on regarde.
    useEffect(() => {
        setIsEditing(false);
        setErrorMsg('');
        setCopied(false);
    }, [photo.id]);

    const handleShare = () => {
        // /objet/:id plutôt que l'adresse de la galerie : c'est elle qui
        // porte les balises donnant la photo en aperçu dans une messagerie,
        // avant de renvoyer le visiteur sur la galerie.
        const url = `${window.location.origin}/objet/${photo.id}`;

        if (navigator.share) {
            navigator.share({
                title: 'AURA Catcher',
                text: photo.caption
                    ? `Regarde cet objet aux couleurs de la Région : ${photo.caption}`
                    : 'Regarde cet objet aux couleurs de la Région',
                url,
            }).catch(console.error);
        } else {
            navigator.clipboard.writeText(url).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            });
        }
    };

    const mutation = useMutation({
        mutationFn: () => updateGalerieCaption(photo.id, draft, author || undefined),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['galerie'] });
            setIsEditing(false);
        },
        onError: (err) => {
            setErrorMsg(err instanceof ApiError ? err.message : 'Erreur lors de l\'enregistrement. Réessayez.');
        },
    });

    return (
        <PhotoViewer
            src={galeriePhotoUrl(photo.id, 'medium')}
            alt={photo.caption ?? 'Photo de la galerie'}
            hasPrevious={hasPrevious}
            hasNext={hasNext}
            onPrevious={onPrevious}
            onNext={onNext}
            onClose={onClose}
            // Pendant l'édition de la légende, les flèches appartiennent au champ.
            captureKeyboard={!isEditing}
        >
            {isEditing ? (
                <form
                    className="galerie-viewer-edit"
                    onSubmit={(e) => { e.preventDefault(); setErrorMsg(''); mutation.mutate(); }}
                >
                    <input
                        type="text"
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        placeholder="Ex: TER floqué, gare de Valence"
                        autoFocus
                    />
                    <button type="submit" className="btn-primary" disabled={mutation.isPending}>
                        {mutation.isPending ? '...' : 'Enregistrer'}
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setIsEditing(false)}>
                        Annuler
                    </button>
                </form>
            ) : (
                <p className="galerie-viewer-caption">
                    {photo.caption || <span className="galerie-viewer-nocaption">Sans légende</span>}
                    <button
                        type="button"
                        className="galerie-viewer-edit-btn"
                        onClick={() => { setDraft(photo.caption ?? ''); setIsEditing(true); }}
                    >
                        <Pencil size={14} /> Modifier la légende
                    </button>
                    <button
                        type="button"
                        className="galerie-viewer-share-btn"
                        onClick={handleShare}
                    >
                        {copied
                            ? <><Check size={14} /> Lien copié</>
                            : <><Share2 size={14} /> Partager</>}
                    </button>
                </p>
            )}

            {errorMsg && <p className="galerie-error">{errorMsg}</p>}

            <p className="galerie-viewer-meta">
                <User size={12} /> {photo.author || 'Anonyme'}
                {' · '}
                <time dateTime={photo.createdAt}>{formatFullDate(photo.createdAt)}</time>
            </p>
        </PhotoViewer>
    );
};

export default GaleriePhotoViewer;
