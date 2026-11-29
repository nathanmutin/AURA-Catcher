import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { MapContainer, TileLayer, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import MarkerClusterGroup from 'react-leaflet-markercluster';
import { fetchPanneaux, fetchTypes, fetchMesPrises } from '../api/client';
import L from 'leaflet';
import { User } from 'lucide-react';
import { LocateControl } from "leaflet.locatecontrol";
import "leaflet.locatecontrol/dist/L.Control.Locate.min.css";
import AddPanneauModal from '../components/AddPanneau/AddPanneauModal.tsx';
import PickedLocationMarker from '../components/AddPanneau/PickedLocationMarker.tsx';
import EditPanneauModal from '../components/PanelForm/EditPanneauModal.tsx';
import { PanneauMarker } from '../components/Marker/PanneauMarker.tsx';
import TypeFilterDropdown from '../components/Map/TypeFilterDropdown.tsx';
import { usePanelFilters } from '../components/Map/usePanelFilters.ts';
import { useIdentity } from '../hooks/useIdentity';
import type { Panneau } from '@shared/types';
import './MapPage.css';

// Fix for default marker icon
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (L.Icon.Default.prototype as L.Icon.Default & { _getIconUrl?: () => string })._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
});

interface MapEventsProps {
    onMapClick: (latlng: L.LatLng) => void;
    isActive: boolean;
}

const MapEvents: React.FC<MapEventsProps> = ({ onMapClick, isActive }) => {
    useMapEvents({
        click: (e) => {
            if (isActive) {
                onMapClick(e.latlng);
            }
        },
    });
    return null;
};

const LocationControl = () => {
    const map = useMap();

    useEffect(() => {
        const lc = new LocateControl({
            locateOptions: {
                enableHighAccuracy: true
            },
            showPopup: false,
        });
        lc.addTo(map);

        return () => {
            lc.remove();
        };
    }, [map]);

    return null;
};

const MapPage: React.FC = () => {
    const { data: panneaux = [] } = useQuery({ queryKey: ['panneaux'], queryFn: fetchPanneaux });
    const { data: types = [] } = useQuery({ queryKey: ['types'], queryFn: fetchTypes });

    // Le même appel que la page Compte, donc une seule requête pour les deux :
    // react-query dédoublonne sur la clé.
    const { username } = useIdentity();
    const { data: mesPrises = [] } = useQuery({
        queryKey: ['mes-prises'],
        queryFn: fetchMesPrises,
        enabled: Boolean(username),
    });
    const mesPanneauIds = new Set(
        mesPrises.map((prise) => prise.panneauId).filter((id): id is number => id !== undefined)
    );
    const [searchParams, setSearchParams] = useSearchParams();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [pickedLocation, setPickedLocation] = useState<{ lat: number; lng: number } | null>(null);

    // Panneau en cours de modification, et si sa modale est visible : elle est
    // masquée (mais pas fermée, pour ne pas perdre la saisie) le temps de
    // choisir une position sur la carte.
    // On garde l'id plutôt que l'objet : après une restauration, le panneau
    // relu depuis la liste doit repeupler le formulaire.
    const [editingPanneauId, setEditingPanneauId] = useState<number | null>(null);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const editingPanneau = panneaux.find(p => p.id === editingPanneauId) ?? null;

    // Quelle modale a demandé de pointer un endroit sur la carte : c'est elle
    // qu'on rouvrira une fois la position choisie (ou l'action annulée).
    const [pickingFor, setPickingFor] = useState<'create' | 'edit' | null>(null);
    const isPickingLocation = pickingFor !== null;

    const locationSelectionTimerRef = useRef<number | null>(null);

    // Le bouton + de la navigation amène ici avec « ajouter=1 » : on ouvre le
    // formulaire, puis on retire le paramètre pour que l'adresse reste propre.
    useEffect(() => {
        if (searchParams.get('ajouter') !== '1') return;
        setIsModalOpen(true);
        const params = new URLSearchParams(searchParams);
        params.delete('ajouter');
        setSearchParams(params, { replace: true });
    }, [searchParams, setSearchParams]);

    useEffect(() => {
        return () => {
            if (locationSelectionTimerRef.current !== null) {
                window.clearTimeout(locationSelectionTimerRef.current);
            }
        };
    }, []);

    const {
        selectedTypeIds, toggleType, toggleAllTypes, filteredPanneaux,
        mesContributionsSeules, toggleMesContributions,
    } = usePanelFilters(types, panneaux, mesPanneauIds);

    const handleMapClick = (latlng: L.LatLng) => {
        setPickedLocation({ lat: latlng.lat, lng: latlng.lng });

        if (locationSelectionTimerRef.current !== null) {
            window.clearTimeout(locationSelectionTimerRef.current);
        }

        // Capturé maintenant : au déclenchement du timer, pickingFor aura été remis à null.
        const target = pickingFor;
        locationSelectionTimerRef.current = window.setTimeout(() => {
            setPickingFor(null);
            if (target === 'edit') {
                setIsEditModalOpen(true);
            } else {
                setIsModalOpen(true);
            }
            locationSelectionTimerRef.current = null;
        }, 300);
    };

    const startPickingLocation = () => {
        setIsModalOpen(false);
        setPickingFor('create');
    };

    const startPickingForEdit = () => {
        setIsEditModalOpen(false);
        // Le marqueur déplaçable part de la position courante du panneau, pour
        // recaler finement plutôt que de repointer à l'aveugle.
        if (editingPanneau) {
            setPickedLocation(prev => prev ?? { lat: editingPanneau.lat, lng: editingPanneau.lng });
        }
        setPickingFor('edit');
    };

    // Annuler le pointage rouvre la modale d'où on venait : la saisie en cours
    // (types, commentaire, photo) n'est pas perdue.
    const cancelPickingLocation = () => {
        const target = pickingFor;
        setPickingFor(null);
        if (target === 'edit') {
            setIsEditModalOpen(true);
        } else if (target === 'create') {
            setIsModalOpen(true);
        }
    };

    const openEditModal = (panneau: Panneau) => {
        // Repart de la position réelle du panneau plutôt que d'une position
        // laissée par un ajout précédent.
        setPickedLocation(null);
        setEditingPanneauId(panneau.id);
        setIsEditModalOpen(true);
    };

    const closeEditModal = () => {
        setIsEditModalOpen(false);
        setEditingPanneauId(null);
        setPickedLocation(null);
    };

    const handleSuccess = () => {
        // La mise à jour se fait via React Query dans AddPanneauModal
        // Could add toast here
    };

    // Récupération de l'ID du panneau sélectionné depuis les paramètres de l'URL
    // pour l'ouvrir automatiquement
    const selectedPanneauId = searchParams.get('panneauId') ? Number(searchParams.get('panneauId')) : null;

    return (
        <div className="map-page">
            <TypeFilterDropdown
                types={types}
                selectedTypeIds={selectedTypeIds}
                onToggleType={toggleType}
                onToggleAll={toggleAllTypes}
            />

            {/* Réservé aux personnes connectées : sans pseudo vérifié, il n'y
                a pas de « mes » à filtrer. */}
            {username && (
                <button
                    type="button"
                    className={`mes-panneaux-btn ${mesContributionsSeules ? 'active' : ''}`}
                    onClick={toggleMesContributions}
                    aria-pressed={mesContributionsSeules}
                >
                    <User size={16} />
                    {mesContributionsSeules ? `Mes contributions (${filteredPanneaux.length})` : 'Mes contributions'}
                </button>
            )}
            <MapContainer
                center={[45.75, 4.85]}
                zoom={7}
                style={{ height: '100%', width: '100%', cursor: isPickingLocation ? 'crosshair' : 'grab' }}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    maxZoom={19}
                />

                <MarkerClusterGroup
                  maxClusterRadius={40}
                  spiderfyOnMaxZoom={true}
                  zoomToBoundsOnClick={true}
                  showCoverageOnHover={false}
                  chunkedLoading={true}
                  chunkInterval={200}
                  chunkDelay={50}
                >
                    {filteredPanneaux.map((panneau) => {
                        const isSelected = panneau.id === selectedPanneauId;
                        return <PanneauMarker key={panneau.id} panneau={panneau} types={types} isSelected={isSelected} onEdit={openEditModal} />;
                    })}
                </MarkerClusterGroup>

                <MapEvents onMapClick={handleMapClick} isActive={isPickingLocation} />
                <LocationControl />
                <PickedLocationMarker
                    location={pickedLocation}
                    isActive={isPickingLocation}
                    onLocationChange={setPickedLocation}
                />
            </MapContainer>

            {/* Picking Instruction */}
            {isPickingLocation && (
                <div className="picking-instruction">
                    <p>
                        {pickingFor === 'edit' ? 'Touchez la carte pour déplacer le panneau' : 'Touchez la carte pour placer le panneau'}
                        {pickedLocation && (
                            <>
                                <br />
                                Position actuelle : {pickedLocation.lat.toFixed(4)}, {pickedLocation.lng.toFixed(4)}
                            </>
                        )}
                    </p>
                    <button onClick={cancelPickingLocation}>Annuler</button>
                </div>
            )}

            <AddPanneauModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onPickLocation={startPickingLocation}
                pickedLocation={pickedLocation}
                setPickedLocation={setPickedLocation}
                onResetLocation={() => {
                    setPickedLocation(null);
                    setPickingFor(null);
                }}
                onSuccess={handleSuccess}
                panneaux={panneaux}
            />

            <EditPanneauModal
                panneau={editingPanneau}
                isOpen={isEditModalOpen}
                onClose={closeEditModal}
                onPickLocation={startPickingForEdit}
                pickedLocation={pickedLocation}
            />
        </div>
    );
};

export default MapPage;
