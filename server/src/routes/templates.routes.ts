import { Router } from 'express';
import { createTemplateSchema, DocumentType, updateTemplateSchema } from '../shared/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import {
  createTemplateVersion,
  getTemplate,
  listActiveTemplates,
  listAllTemplates,
  setTemplateActive,
} from '../services/template.service.js';

export const templatesRouter = Router();
templatesRouter.use(requireAuth, requireCsrf);
const admin = requireRole('ADMIN');

// Staff: active templates for dropdowns (optionally filtered by ?documentType=...). Admin with ?all=1: every version.
templatesRouter.get('/', async (req, res) => {
  if (req.query.all === '1' && req.user!.role === 'ADMIN') {
    res.json(await listAllTemplates());
    return;
  }
  const documentType = req.query.documentType
    ? DocumentType.parse(req.query.documentType)
    : undefined;
  res.json(await listActiveTemplates(documentType));
});

templatesRouter.get('/:id', admin, async (req, res) => {
  res.json(await getTemplate(String(req.params.id)));
});

templatesRouter.post('/', admin, async (req, res) => {
  res.status(201).json(await createTemplateVersion(createTemplateSchema.parse(req.body)));
});

templatesRouter.patch('/:id', admin, async (req, res) => {
  const { active } = updateTemplateSchema.parse(req.body);
  res.json(await setTemplateActive(String(req.params.id), active));
});
