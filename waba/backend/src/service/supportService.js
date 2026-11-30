import * as supportModel from '../models/supportModel.js';

export const getPublicFaqs = async (query) => await supportModel.getPublicFaqs(query);
export const getAdminFaqs = async (query) => await supportModel.getAdminFaqs(query);
export const createFaq = async (adminId, data, ip) => await supportModel.createFaq(adminId, data, ip);
export const updateFaq = async (adminId, faqId, data, ip) => await supportModel.updateFaq(adminId, faqId, data, ip);
export const deleteFaq = async (adminId, faqId, ip) => await supportModel.deleteFaq(adminId, faqId, ip);

export const getMyQnaList = async (params) => await supportModel.getMyQnaList(params);
export const getMyQnaDetail = async (userId, inquiryId) => await supportModel.getMyQnaDetail(userId, inquiryId);
export const createQna = async (userId, data) => await supportModel.createQna(userId, data);
export const updateMyQna = async (userId, inquiryId, data) => await supportModel.updateMyQna(userId, inquiryId, data);
export const deleteMyQna = async (userId, inquiryId) => await supportModel.deleteMyQna(userId, inquiryId);

export const getAdminQnaList = async (query) => await supportModel.getAdminQnaList(query);
export const getAdminQnaDetail = async (inquiryId) => await supportModel.getAdminQnaDetail(inquiryId);
export const updateAdminQnaStatus = async (adminId, inquiryId, status, ip) => await supportModel.updateAdminQnaStatus(adminId, inquiryId, status, ip);
export const answerAdminQna = async (adminId, inquiryId, answerContent, ip) => await supportModel.answerAdminQna(adminId, inquiryId, answerContent, ip);
