import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchPanneaux, fetchTypes, photoUrl } from '../../api/client';
import { STORAGE_KEYS } from '../../utils/constants';
import { captchaAttendu } from '../../utils/visite';
import './FakeReCaptcha.css';

interface CaptchaImage {
    id: string;
    src: string;
    isAura: boolean;
}

const COMMUNE_TYPE_NAME = 'Commune';

// Import automatically all images in the assets/recaptcha folder
const piegeModules = import.meta.glob<{ default: string }>('../../assets/recaptcha/*.{jpg,jpeg,png,webp,avif}', { eager: true });

const ALL_PIEGE_IMAGES: CaptchaImage[] = Object.values(piegeModules).map((mod, index) => ({
    id: `piege-${index}`,
    src: mod.default,
    isAura: false
}));

function shuffleArray<T>(array: T[]): T[] {
    return [...array].sort(() => Math.random() - 0.5);
}

interface Props {
    // Prévient que l'écran est libre : l'épreuve occupe tout l'affichage,
    // et rien d'autre ne doit se poser dessus tant qu'elle y est.
    onResolu?: () => void;
}

const FakeReCaptcha: React.FC<Props> = ({ onResolu }) => {
    const [isVisible, setIsVisible] = useState(false);
    const [images, setImages] = useState<CaptchaImage[]>([]);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [errorMsg, setErrorMsg] = useState('');

    // La condition vit dans utils/visite : ce qui attend la fin de
    // l'épreuve a besoin de savoir, avant toute chose, si elle va venir.
    const [shouldCheck] = useState(captchaAttendu);

    const { data: panneaux, isSuccess: panneauxLoaded } = useQuery({
        queryKey: ['panneaux'],
        queryFn: fetchPanneaux,
        enabled: shouldCheck,
    });
    // Le type "Commune" est résolu par son nom plutôt qu'un id en dur : l'ordre
    // ou la présence des types en base peut changer sans casser ce composant.
    const { data: types, isSuccess: typesLoaded } = useQuery({
        queryKey: ['types'],
        queryFn: fetchTypes,
        enabled: shouldCheck,
    });

    useEffect(() => {
        if (!shouldCheck || images.length > 0) return;
        if (!panneauxLoaded || !typesLoaded || !panneaux || !types) return;

        const communeType = types.find(t => t.name === COMMUNE_TYPE_NAME);
        if (!communeType) return;

        const communePanels = panneaux.filter(p => p.typeIds.includes(communeType.id));

        if (communePanels.length > 0) {
            // If we don't have enough panels, repeat them to reach 6
            let availablePanels = [...communePanels];
            while (availablePanels.length < 6) {
                availablePanels = [...availablePanels, ...communePanels];
            }

            // Pick exactly 6
            const shuffledPanels = shuffleArray(availablePanels).slice(0, 6);
            const auraImages: CaptchaImage[] = shuffledPanels.map((p, index) => ({
                id: `aura-${p.id}-${index}`,
                src: photoUrl(p.imageIds[0]),
                isAura: true
            }));

            // We pick exactly 3 random pièges
            const selectedPieges = shuffleArray(ALL_PIEGE_IMAGES).slice(0, 3);

            setImages(shuffleArray([...auraImages, ...selectedPieges]));
            setIsVisible(true);
        } else {
            // Aucun panneau « Commune » : l'épreuve ne se montera pas. Le
            // dire libère ce qui l'attendait, plutôt que de le laisser
            // patienter devant un écran qui ne viendra jamais.
            onResolu?.();
        }
    }, [panneauxLoaded, typesLoaded, panneaux, types, images.length, shouldCheck, onResolu]);

    if (!isVisible) return null;

    const toggleSelect = (id: string) => {
        setErrorMsg('');
        if (selectedIds.includes(id)) {
            setSelectedIds(selectedIds.filter(selId => selId !== id));
        } else {
            setSelectedIds([...selectedIds, id]);
        }
    };

    const handleVerify = () => {
        const selectedImages = images.filter(img => selectedIds.includes(img.id));
        const hasPiege = selectedImages.some(img => !img.isAura);
        const missedAura = images.some(img => img.isAura && !selectedIds.includes(img.id));

        if (hasPiege) {
            setErrorMsg("Erreur : Vous avez sélectionné un panneau d'une autre région. Êtes-vous un espion ?");
        } else if (missedAura) {
            setErrorMsg("Erreur : Il manque des panneaux de la Région. Regardez mieux !");
        } else {
            // Success
            setIsVisible(false);
            localStorage.setItem(STORAGE_KEYS.LAST_VISIT, Date.now().toString());
            onResolu?.();
        }
    };

    return (
        <div className="recaptcha-overlay">
            <div className="recaptcha-modal">
                <div className="recaptcha-header">
                    <p className="recaptcha-title">Sélectionnez toutes les images avec</p>
                    <p className="recaptcha-subtitle">des panneaux de la Région</p>
                </div>

                <div className="recaptcha-grid">
                    {images.map(img => (
                        <div
                            key={img.id}
                            className={`recaptcha-cell ${selectedIds.includes(img.id) ? 'selected' : ''}`}
                            onClick={() => toggleSelect(img.id)}
                        >
                            <img src={img.src} alt="Captcha part" />
                            {selectedIds.includes(img.id) && (
                                <div className="recaptcha-checkmark">
                                    <svg viewBox="0 0 24 24" fill="white">
                                        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                                    </svg>
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {errorMsg && <div className="recaptcha-error">{errorMsg}</div>}

                <div className="recaptcha-footer">
                    <button className="recaptcha-verify-btn" onClick={handleVerify}>
                        Valider
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FakeReCaptcha;
