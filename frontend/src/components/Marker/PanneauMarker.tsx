import React, { useEffect, useState, useRef } from 'react';
import { Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { User, Calendar, Share2, Check, ImagePlus, Pencil } from 'lucide-react';
import type { Panneau, PanelType } from '@shared/types';
import { photoUrl } from '../../api/client';
import { PhotoCarousel } from './PhotoCarousel';
import PhotoViewer from '../Photos/PhotoViewer';
import AddPanneauModal from '../AddPanneau/AddPanneauModal';
import './PanneauMarker.css';

interface PanneauMarkerProps {
    panneau: Panneau;
    types: PanelType[];
    isSelected?: boolean;
    onEdit: (panneau: Panneau) => void;
}

export const PanneauMarker: React.FC<PanneauMarkerProps> = ({ panneau, types, isSelected = false, onEdit }) => {
    const map = useMap();
    const markerRef = useRef<L.Marker>(null);
    const [copied, setCopied] = useState(false);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    // Index de la photo ouverte en grand, ou null si la visionneuse est fermée.
    const [zoomIndex, setZoomIndex] = useState<number | null>(null);

    const handleShare = (e: React.MouseEvent) => {
        e.stopPropagation();
        // /panneau/:id plutôt que la carte directement : cette adresse-là
        // porte les balises qui donnent sa photo en aperçu dans WhatsApp ou
        // Signal, et renvoie ensuite le visiteur sur la carte.
        const url = `${window.location.origin}/panneau/${panneau.id}`;

        if (navigator.share) {
            navigator.share({
                title: 'AURA Catcher',
                text: panneau.comment
                    ? `Regarde ce magnifique panneau de la Région : ${panneau.comment}`
                    : 'Regarde ce magnifique panneau de la Région',
                url: url
            }).catch(console.error);
        } else {
            navigator.clipboard.writeText(url).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            });
        }
    };

    const handleUploadSuccess = () => {
        setIsUploadModalOpen(false);
    };

    const handleMarkerClick = () => {
        const mapSize = map.getSize();
        const targetCenterPoint = map.latLngToContainerPoint([panneau.lat, panneau.lng]);
        targetCenterPoint.y -= mapSize.y * 0.2;

        const newCenter = map.containerPointToLatLng(targetCenterPoint);

        map.flyTo(newCenter, map.getZoom());

        // If spiderfied, open the popup after a short delay to ensure it opens correctly
        const spiderfiedMarker = markerRef.current as L.Marker & {
            _spiderLeg?: unknown;
            __parent?: { spiderfy: () => void };
        };

        if (spiderfiedMarker._spiderLeg !== undefined) {
            const timer = setTimeout(() => {
                spiderfiedMarker.__parent?.spiderfy();
                markerRef.current?.openPopup();
            }, 400);
            return () => clearTimeout(timer);
        }
    };

    const handleSelected = () => {
        const lat_offset = map.getSize().y / 150000;
        map.setView([panneau.lat + lat_offset, panneau.lng], 15, { animate: false });

        const timer = setTimeout(() => {
            markerRef.current?.openPopup();
        }, 200);
        return () => clearTimeout(timer);
    }

    useEffect(() => {
        if (isSelected) {
            handleSelected();
        }
    }, [isSelected]);

    return (
        <>
            <Marker
                ref={markerRef}
                position={[panneau.lat, panneau.lng]}
                eventHandlers={{
                    click: handleMarkerClick
                }}
            >
                <Popup className="custom-popup">
                    <div className="popup-content">
                        <div className="popup-img-wrapper">
                            <PhotoCarousel
                                photoUrl={(imageId) => photoUrl(imageId)}
                                onPhotoClick={setZoomIndex}
                                imageIds={panneau.imageIds}
                                alt="Panneau AURA"
                            />
                        </div>

                        <div className="popup-types">
                            {panneau.typeIds.map(typeId => {
                                const type = types.find(t => t.id === typeId);
                                return type ? (
                                    <span key={type.id} className="popup-type">
                                        {type.name}
                                    </span>
                                ) : null;
                            })}
                        </div>

                        <div className="popup-details">
                            <div className="popup-comment">{panneau.comment ? panneau.comment : "Aucun commentaire"}</div>
                            <div className="popup-footer">
                                <div className="popup-author-date">
                                    <span className="popup-author">
                                        <User size={12} className="popup-icon" /> {panneau.author || 'Anonyme'}
                                    </span>
                                    <span className="popup-date">
                                        <Calendar size={12} className="popup-icon" /> {new Date(panneau.createdAt).toLocaleDateString()}
                                    </span>
                                </div>
                                <div className="popup-actions">
                                    <button
                                        className="popup-add-photo-btn"
                                        onClick={() => onEdit(panneau)}
                                        title="Modifier ce panneau"
                                        aria-label="Modifier ce panneau"
                                    >
                                        <Pencil size={18} />
                                    </button>
                                    <button
                                        className="popup-add-photo-btn"
                                        onClick={() => setIsUploadModalOpen(true)}
                                        title="Ajouter une photo"
                                        aria-label="Ajouter une photo"
                                    >
                                        <ImagePlus size={18} />
                                    </button>
                                    <button className="popup-share-btn" onClick={handleShare} title="Partager ce panneau">
                                        {copied ? <Check size={18} color="green" /> : <Share2 size={18} />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </Popup>
            </Marker>

            {zoomIndex !== null && (
                <PhotoViewer
                    // La taille intermédiaire : l'original peut peser plusieurs Mo.
                    src={photoUrl(panneau.imageIds[zoomIndex], 'medium')}
                    alt={`Panneau ${panneau.id}`}
                    hasPrevious={zoomIndex > 0}
                    hasNext={zoomIndex < panneau.imageIds.length - 1}
                    onPrevious={() => setZoomIndex(zoomIndex - 1)}
                    onNext={() => setZoomIndex(zoomIndex + 1)}
                    onClose={() => setZoomIndex(null)}
                >
                    <p className="photo-viewer-legende">
                        {panneau.comment || <span className="photo-viewer-sanslegende">Aucun commentaire</span>}
                    </p>
                    <p className="photo-viewer-meta">
                        {panneau.author || 'Anonyme'}
                        {panneau.imageIds.length > 1 && ` · photo ${zoomIndex + 1} sur ${panneau.imageIds.length}`}
                    </p>
                </PhotoViewer>
            )}

            <AddPanneauModal
                isOpen={isUploadModalOpen}
                onClose={() => setIsUploadModalOpen(false)}
                onSuccess={handleUploadSuccess}
                mode="addPhoto"
                panneauId={panneau.id}
            />
        </>
    );
};
