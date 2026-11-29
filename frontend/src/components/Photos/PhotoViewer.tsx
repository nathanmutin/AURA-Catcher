import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import './PhotoViewer.css';

interface Props {
    src: string;
    alt: string;
    hasPrevious: boolean;
    hasNext: boolean;
    onPrevious: () => void;
    onNext: () => void;
    onClose: () => void;
    // Le bloc sous la photo : légende, auteur, actions. Chaque usage y met ce
    // qui lui appartient — la visionneuse, elle, ne connaît qu'une image.
    children?: React.ReactNode;
    // Un parent qui ouvre une saisie garde le clavier pour lui : sinon les
    // flèches feraient défiler les photos pendant qu'on écrit.
    captureKeyboard?: boolean;
}

/**
 * La photo en grand, sur fond sombre, avec ses flèches.
 *
 * Une seule pour tout le site : la galerie et la carte montraient la même
 * chose de deux façons différentes, et la version carte ne savait même pas
 * agrandir.
 */
const PhotoViewer: React.FC<Props> = ({
    src, alt, hasPrevious, hasNext, onPrevious, onNext, onClose, children, captureKeyboard = true,
}) => {
    useEffect(() => {
        if (!captureKeyboard) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
            if (event.key === 'ArrowLeft' && hasPrevious) { event.stopPropagation(); onPrevious(); }
            if (event.key === 'ArrowRight' && hasNext) { event.stopPropagation(); onNext(); }
        };
        // En phase de capture, et seulement pour les touches qu'on consomme :
        // la visionneuse s'ouvre par-dessus une carte Leaflet, qui écoute elle
        // aussi Échap et les flèches. Une couche qui prend tout l'écran doit
        // garder pour elle les touches auxquelles elle répond.
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [captureKeyboard, hasPrevious, hasNext, onPrevious, onNext, onClose]);

    const arrete = (action: () => void) => (event: React.MouseEvent) => {
        event.stopPropagation();
        action();
    };

    // Montée sur <body> plutôt qu'à sa place dans l'arbre : elle s'ouvre
    // aussi depuis une bulle Leaflet, où un élément plein écran se ferait
    // rogner par les plans de la carte et où les clics repartiraient dedans.
    return createPortal(
        <div className="photo-viewer" onClick={onClose} role="dialog" aria-modal="true" aria-label={alt}>
            <button className="photo-viewer-close" onClick={arrete(onClose)} aria-label="Fermer">
                <X size={22} />
            </button>

            {hasPrevious && (
                <button
                    className="photo-viewer-nav photo-viewer-nav--prev"
                    onClick={arrete(onPrevious)}
                    aria-label="Photo précédente"
                >
                    <ChevronLeft size={28} />
                </button>
            )}
            {hasNext && (
                <button
                    className="photo-viewer-nav photo-viewer-nav--next"
                    onClick={arrete(onNext)}
                    aria-label="Photo suivante"
                >
                    <ChevronRight size={28} />
                </button>
            )}

            {/* Le clic sur la photo et sur ses informations ne referme pas. */}
            <figure className="photo-viewer-figure" onClick={(event) => event.stopPropagation()}>
                <img src={src} alt={alt} />
                {children && <figcaption className="photo-viewer-info">{children}</figcaption>}
            </figure>
        </div>,
        document.body
    );
};

export default PhotoViewer;
