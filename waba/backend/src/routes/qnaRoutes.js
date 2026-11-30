import express from 'express';
import { verifyToken } from '../middleware/authMiddleware.js';
import * as supportController from '../controller/supportController.js';

const router = express.Router();

router.get('/', verifyToken, supportController.getMyQnaList);
router.get('/:inquiryId', verifyToken, supportController.getMyQnaDetail);
router.post('/', verifyToken, supportController.createQna);
router.patch('/:inquiryId', verifyToken, supportController.updateMyQna);
router.delete('/:inquiryId', verifyToken, supportController.deleteMyQna);

export default router;
