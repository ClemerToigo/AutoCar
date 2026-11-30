const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const service = require('../services/publico.service');
const clientes = require('../services/clientes.service');
router.get('/veiculos', async (req, res) => res.json(await service.vehicles(req.query)));
router.get('/veiculos/:id', async (req, res) => res.json(await service.vehicle(req.params.id)));
router.get('/servicos', async (req, res) => res.json(await service.services(req.query)));
router.post('/interesses', rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Muitas solicitações de contato. Tente novamente mais tarde.' } }), async (req, res) => {
  await clientes.interest(req.body);
  res.status(201).json({ message: 'Interesse registrado. A equipe AutoCar poderá entrar em contato pelos dados informados.' });
});
module.exports = router;
