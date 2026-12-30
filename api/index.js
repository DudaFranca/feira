// Vercel Serverless Function — delega todas as rotas /api/* ao backend do Feirou
import { handleApi } from '../lib/backend.js';

export default async function handler(req, res) {
  return handleApi(req, res);
}
