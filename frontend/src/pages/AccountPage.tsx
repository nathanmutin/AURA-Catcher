import React from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, Mail, Sparkles } from 'lucide-react';
import { SiWhatsapp } from '@icons-pack/react-simple-icons';
import AccountPanel from '../components/Account/AccountPanel';
import MesPrises from '../components/Account/MesPrises';
import { useIdentity } from '../hooks/useIdentity';
import { anneeDuBilan } from '../utils/dates';
import './AccountPage.css';

/**
 * La page Compte, identique sur mobile et sur ordinateur : l'identité de
 * l'appareil, et les quelques liens qui n'ont plus de place dans la
 * navigation.
 */
const AccountPage: React.FC = () => {
    // L'historique n'existe que pour un pseudo vérifié : sans lui, rien à
    // montrer, et la carte du compte garde sa seule invitation à le protéger.
    const { username } = useIdentity();
    const annee = anneeDuBilan(new Date());

    return (
    <div className="account-page">
        <div className="account-card">
            <h1>Compte</h1>
            <AccountPanel />
        </div>

        {username && (
            <div className="account-card">
                <h2>Mes prises</h2>
                <MesPrises />
            </div>
        )}

        {username && (
            <div className="account-card">
                <h2>Bilan de l'année</h2>
                <p className="account-rewind-accroche">
                    Vos panneaux, votre territoire et votre rythme de chasse en {annee}, rien que pour vous.
                </p>
                <Link className="account-external" to={`/rewind/${annee}`}>
                    <Sparkles size={20} /> AURA Catcher Rewind {annee}
                </Link>
            </div>
        )}

        <div className="account-card">
            <h2>Rejoindre les autres</h2>
            <a
                className="account-external"
                href="https://chat.whatsapp.com/KwSXNjGhSJ5BkzgSqcHnSP"
                target="_blank"
                rel="noopener noreferrer"
            >
                <SiWhatsapp size={20} /> Groupe WhatsApp
            </a>
            <a className="account-external" href="mailto:contact@aura.nitum.fr">
                <Mail size={20} /> contact@aura.nitum.fr
            </a>
            <Link className="account-external" to="/projet#demarche">
                <HelpCircle size={20} /> À propos et démarche
            </Link>
        </div>
    </div>
    );
};

export default AccountPage;
