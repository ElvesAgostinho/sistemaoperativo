import express from 'express';
import { listarReunioes, detalhesReuniao, criarReuniao, processarTranscricao, adicionarTarefa, editarTarefa, apagarTarefa, apagarReuniao, gerarAtaPdf } from '../controllers/reunioesController';

const router = express.Router();

router.get('/', listarReunioes);
router.post('/', criarReuniao);
router.get('/:id', detalhesReuniao);
router.delete('/:id', apagarReuniao);
router.post('/:id/process-transcript', processarTranscricao);
router.post('/:id/tarefas', adicionarTarefa);
router.put('/:id/tarefas/:tarefaId', editarTarefa);
router.delete('/:id/tarefas/:tarefaId', apagarTarefa);
router.get('/:id/ata-pdf', gerarAtaPdf);

export default router;
