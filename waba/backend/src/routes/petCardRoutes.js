import express from 'express';
import { verifyToken } from '../middleware/authMiddleware.js';
import * as petCardController from '../controller/petCardController.js';

const router = express.Router();

router.get('/my', verifyToken, petCardController.getMyPetCards);
router.get('/:cardId', petCardController.getPetCardById);
router.patch('/:cardId/pet', verifyToken, petCardController.updatePetCardPet);
router.delete('/:cardId', verifyToken, petCardController.deletePetCard);

export default router;
