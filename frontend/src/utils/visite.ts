import { STORAGE_KEYS } from './constants';

const DELAI_EPREUVE_MS = 31 * 24 * 60 * 60 * 1000;

/**
 * L'épreuve anti-robot va-t-elle s'afficher ? Elle occupe tout l'écran, et
 * rien d'autre ne doit se poser par-dessus.
 *
 * La condition est celle de FakeReCaptcha, qui s'en sert aussi : une seule
 * définition, donc pas de dérive entre ce qui s'affiche et ce qui l'attend.
 */
export function captchaAttendu(): boolean {
    if (/bot|googlebot|crawler|spider|robot|crawling/i.test(navigator.userAgent)) return false;
    const derniere = localStorage.getItem(STORAGE_KEYS.LAST_VISIT);
    return !derniere || Date.now() - Number(derniere) > DELAI_EPREUVE_MS;
}
