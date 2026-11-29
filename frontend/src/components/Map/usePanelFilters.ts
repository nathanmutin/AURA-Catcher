import { useEffect, useState } from 'react';
import type { PanelType, Panneau } from '@shared/types';

/**
 * Les filtres de la carte : par type, et — pour qui est connecté — sur ses
 * seules contributions.
 *
 * `mesPanneauIds` vient de l'historique : les panneaux qu'on a créés et ceux
 * auxquels on a ajouté une photo. Vide ou absent, le filtre ne s'applique
 * pas.
 */
export function usePanelFilters(types: PanelType[], panneaux: Panneau[], mesPanneauIds?: Set<number>) {
    const [selectedTypeIds, setSelectedTypeIds] = useState<number[]>([]);
    const [hasInitialized, setHasInitialized] = useState(false);
    const [mesContributionsSeules, setMesContributionsSeules] = useState(false);

    // Tous les types sont sélectionnés par défaut, dès qu'ils sont chargés.
    useEffect(() => {
        if (types.length > 0 && !hasInitialized) {
            setSelectedTypeIds(types.map(t => t.id));
            setHasInitialized(true);
        }
    }, [types, hasInitialized]);

    const toggleType = (id: number) => {
        setSelectedTypeIds(prev =>
            prev.includes(id) ? prev.filter(tId => tId !== id) : [...prev, id]
        );
    };

    const toggleAllTypes = () => {
        setSelectedTypeIds(prev => (prev.length === types.length ? [] : types.map(t => t.id)));
    };

    const parType = panneaux.filter(p => p.typeIds.some(tid => selectedTypeIds.includes(tid)));

    const filteredPanneaux = mesContributionsSeules && mesPanneauIds
        ? parType.filter(p => mesPanneauIds.has(p.id))
        : parType;

    return {
        selectedTypeIds,
        toggleType,
        toggleAllTypes,
        filteredPanneaux,
        mesContributionsSeules,
        toggleMesContributions: () => setMesContributionsSeules(v => !v),
    };
}
