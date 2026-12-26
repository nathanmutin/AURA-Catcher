import { Router } from 'express';
import panneauxRoutes from './panneaux';
import photosRoutes from './photos';
import statsRoutes from './stats';
import typesRoutes from './types';
import authRoutes from './auth';
import galerieRoutes from './galerie';
import feedRoutes from './feed';
import mesPrisesRoutes from './mesPrises';
import rewindRoutes from './rewind';

const router = Router();

router.use(panneauxRoutes);
router.use(photosRoutes);
router.use(statsRoutes);
router.use(typesRoutes);
router.use(authRoutes);
router.use(galerieRoutes);
router.use(feedRoutes);
router.use(mesPrisesRoutes);
router.use(rewindRoutes);

export default router;
