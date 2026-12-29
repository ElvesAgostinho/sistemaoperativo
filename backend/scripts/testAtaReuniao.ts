/**
 * Testes da ata profissional: prazos ditos na reunião → datas exatas,
 * responsáveis → pessoas da empresa, e o PDF da ata (texto legível pelo
 * módulo de Documentos). Dados fictícios.
 *
 *   npx ts-node scripts/testAtaReuniao.ts [pasta-para-guardar-o-pdf]
 */
import fs from 'fs';
import path from 'path';
import { dataCredivel, juntarPessoas, Pessoa, prazoEmTexto, resolverPrazo, resolverResponsavel } from '../src/services/PrazosTarefasService';
import { AtaPdfService, DadosAtaPdf } from '../src/services/AtaPdfService';
import type { AtaEstruturada } from '../src/services/AtaReuniaoService';

let falhas = 0, total = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
    total++;
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) { falhas++; console.log(`✗ ${nome}\n    obtido:   ${JSON.stringify(obtido)}\n    esperado: ${JSON.stringify(esperado)}`); }
    else console.log(`✓ ${nome}`);
}

// ─── Prazos (reunião numa quarta-feira, 13/01/2027) ─────────────────────────
const DIA = '2027-01-13';
const casos: Array<[string, string | null, boolean?]> = [
    ['amanhã', '2027-01-14'],
    ['depois de amanhã', '2027-01-15'],
    ['hoje até ao fim do dia', '2027-01-13'],
    ['até sexta-feira', '2027-01-15'],
    ['até segunda', '2027-01-18'],
    ['até quarta-feira', '2027-01-20'],
    ['sexta-feira da próxima semana', '2027-01-22'],
    ['daqui a quinze dias', '2027-01-28'],
    ['em duas semanas', '2027-01-27'],
    ['dentro de 3 dias úteis', '2027-01-18'],
    ['daqui a um mês', '2027-02-13'],
    ['até ao fim do mês', '2027-01-31'],
    ['até ao final do próximo mês', '2027-02-28'],
    ['até 10/02', '2027-02-10'],
    ['até 5 de janeiro', '2028-01-05'],
    ['até ao dia 20', '2027-01-20'],
    ['até ao dia 5', '2027-02-05'],
    ['até ao fim da semana', '2027-01-15'],
    ['até ao fim do ano', '2027-12-31'],
];
for (const [frase, data] of casos) igual(`prazo "${frase}"`, resolverPrazo(frase, DIA), data ? { data, exata: true } : null);
igual('prazo vago "na próxima semana" → sexta, a confirmar', resolverPrazo('na próxima semana', DIA), { data: '2027-01-22', exata: false });
igual('prazo vago "em março" → fim de março, a confirmar', resolverPrazo('em março', DIA), { data: '2027-03-31', exata: false });
igual('"até à próxima reunião" não é data', resolverPrazo('até à próxima reunião', DIA), null);
igual('"quando puder" não é data', resolverPrazo('quando puder', DIA), null);
igual('sem expressão', resolverPrazo(null, DIA), null);
igual('"até sexta" dito numa sexta → a sexta seguinte', resolverPrazo('até sexta', '2027-01-15'), { data: '2027-01-22', exata: true });
igual('fim de fevereiro em ano bissexto', resolverPrazo('até ao fim do mês', '2028-02-10'), { data: '2028-02-29', exata: true });
igual('"daqui a um mês" a 31 de janeiro → 28 de fevereiro', resolverPrazo('daqui a um mês', '2027-01-31'), { data: '2027-02-28', exata: true });

igual('data da IA no passado não serve', dataCredivel('2026-12-01', DIA), null);
igual('data da IA a 4 anos não serve', dataCredivel('2031-01-13', DIA), null);
igual('data da IA impossível não serve', dataCredivel('2027-02-30', DIA), null);
igual('data da IA credível', dataCredivel('2027-02-01', DIA), '2027-02-01');
igual('prazo em texto', prazoEmTexto('2027-01-15'), '15/01/2027');
igual('sem prazo em texto', prazoEmTexto(null), 'Sem prazo');

// ─── Responsáveis ───────────────────────────────────────────────────────────
const pessoas: Pessoa[] = juntarPessoas(
    [{ nome: 'Ana Ribeiro', papel: 'Anfitrião' }, { nome: 'Rui Matos', papel: 'Convidado' }, { nome: 'Marta Faria', papel: 'Convidado' }, { nome: 'Participantes da chamada', papel: 'Convidado' }],
    [{ id: 'u-ana', nome: 'Ana Ribeiro' }, { id: 'u-rui', nome: 'Rui Teixeira' }, { id: 'u-sem', nome: '' }],
);
igual('a pessoa da reunião que é utilizador fica ligada a ele, com o papel da reunião',
    pessoas.find(p => p.nome === 'Ana Ribeiro'), { nome: 'Ana Ribeiro', perfil_id: 'u-ana', papel: 'Anfitrião' });
igual('"Participantes da chamada" não é pessoa', pessoas.some(p => p.nome === 'Participantes da chamada'), false);
igual('"Ana" → Ana Ribeiro', resolverResponsavel('Ana', pessoas), { nome: 'Ana Ribeiro', perfil_id: 'u-ana', certo: true });
igual('"ana ribeiro" (minúsculas) → Ana Ribeiro', resolverResponsavel('ana ribeiro', pessoas), { nome: 'Ana Ribeiro', perfil_id: 'u-ana', certo: true });
igual('"Rui" com dois Ruis → fica como dito, a confirmar', resolverResponsavel('Rui', pessoas), { nome: 'Rui', perfil_id: null, certo: false });
igual('"Rui Teixeira" → utilizador', resolverResponsavel('Rui Teixeira', pessoas), { nome: 'Rui Teixeira', perfil_id: 'u-rui', certo: true });
igual('"Marta" → convidada, sem utilizador', resolverResponsavel('Marta', pessoas), { nome: 'Marta Faria', perfil_id: null, certo: true });
igual('"Participantes da chamada" → não definido', resolverResponsavel('Participantes da chamada', pessoas), { nome: 'Não definido', perfil_id: null, certo: false });
igual('alguém de fora → como foi dito, a confirmar', resolverResponsavel('Carlos Mendes', pessoas), { nome: 'Carlos Mendes', perfil_id: null, certo: false });
igual('sem responsável', resolverResponsavel(null, pessoas), { nome: 'Não definido', perfil_id: null, certo: false });

// ─── PDF da ata ─────────────────────────────────────────────────────────────
const ata: AtaEstruturada = {
    versao: 2,
    titulo: 'Reunião de acompanhamento comercial',
    resumo: 'A reunião teve por objetivo rever a proposta comercial para o cliente fictício Exemplo, Lda. e acertar o calendário de entrega.\n\nFoi aprovada a revisão do preço e definido o plano de ação para as duas semanas seguintes.',
    ordem_trabalhos: [
        { titulo: 'Revisão da proposta comercial', discussao: 'Ana Ribeiro apresentou a proposta revista, com uma redução de 5% no preço global. Rui Matos referiu que o cliente pedira prazos de pagamento a 60 dias.', deliberacoes: ['Foi aprovada a redução de 5% no preço global.', 'O prazo de pagamento mantém-se a 30 dias.'] },
        { titulo: 'Calendário de entrega', discussao: 'Marta Faria informou que a equipa técnica consegue entregar a primeira fase até ao fim do mês.', deliberacoes: [] },
    ],
    assuntos_pendentes: ['Condições de manutenção depois da entrega.'],
    proxima_reuniao: { combinada: true, data: '2027-01-27', hora: '10:00', nota: 'Por videoconferência.' },
    pontos_relevantes: ['Redução de 5% aprovada.', 'Primeira fase até 31/01/2027.'],
    pontos_atencao: ['O cliente pode pedir mais prazo de pagamento.'],
    recomendacoes: ['Confirmar por escrito as condições acordadas.'],
    modelo: 'teste', gerada_em: '2027-01-13T11:00:00Z', fuso: 'Europe/Lisbon',
};
const dados: DadosAtaPdf = {
    reuniao: {
        id: '00000000-0000-0000-0000-000000000000', titulo: 'Acompanhamento comercial', data_hora: '2027-01-13T10:00:00Z',
        inicio_real: '2027-01-13T10:02:00Z', fim_real: '2027-01-13T10:47:00Z', ata, ata_numero: 3, ata_ano: 2027,
        presencas: [
            { nome: 'Ana Ribeiro', papel: 'Anfitrião', entrou: Date.parse('2027-01-13T10:02:00Z'), saiu: Date.parse('2027-01-13T10:47:00Z') },
            { nome: 'Rui Matos', papel: 'Convidado', entrou: Date.parse('2027-01-13T10:03:00Z'), saiu: Date.parse('2027-01-13T10:46:00Z') },
            { nome: 'Marta Faria', papel: 'Equipa', entrou: Date.parse('2027-01-13T10:05:00Z'), saiu: null },
        ] as any,
    },
    tarefas: [
        { descricao: 'Enviar a proposta revista ao cliente', responsavel: 'Ana Ribeiro', prazo: '15/01/2027', prazo_data: '2027-01-15', a_confirmar: false },
        { descricao: 'Preparar o calendário da primeira fase', responsavel: 'Marta Faria', prazo: '31/01/2027', prazo_data: '2027-01-31', a_confirmar: true },
        { descricao: 'Rever as condições de manutenção', responsavel: 'Não definido', prazo: 'Sem prazo', prazo_data: null, a_confirmar: true },
    ],
    empresa: { nome: 'Empresa Exemplo, Lda.', nif: '500000000', morada: 'Rua Fictícia, 1, Lisboa', telefone: '+351 210 000 000' },
    fuso: 'Europe/Lisbon',
};

(async () => {
    const pdf = await AtaPdfService.gerar(dados);
    igual('o PDF começa por %PDF-1.4', pdf.subarray(0, 8).toString('latin1'), '%PDF-1.4');
    const texto: string = (await require('pdf-parse')(new Uint8Array(pdf))).text;
    for (const pedaco of ['ATA N.º 3/2027', 'Presenças', 'Ordem de trabalhos', 'Deliberações', 'Plano de ação', 'Enviar a proposta revista ao cliente', '15/01/2027', 'Por definir', 'a confirmar', 'Próxima reunião', '27/01/2027', 'Encerramento', 'Página 1 de', 'Aos 13 dias do mês de janeiro de 2027', 'pelas 10h02, realizou-se por videoconferência', 'Equipa da empresa']) {
        igual(`o texto do PDF tem "${pedaco}"`, texto.replace(/\s+/g, ' ').toLowerCase().includes(pedaco.toLowerCase()), true);
    }
    const antiga = await AtaPdfService.gerar({ ...dados, reuniao: { ...dados.reuniao, ata: null, ata_numero: null, presencas: null, resumo_ia: 'Resumo antigo.', pontos_altos: '["Ponto antigo"]' } });
    const textoAntigo: string = (await require('pdf-parse')(new Uint8Array(antiga))).text;
    igual('ata antiga: resumo e pontos', textoAntigo.includes('Resumo antigo.') && textoAntigo.includes('Ponto antigo'), true);

    const pasta = process.argv[2];
    if (pasta) { fs.writeFileSync(path.join(pasta, 'ata-exemplo.pdf'), pdf); console.log(`PDF em ${path.join(pasta, 'ata-exemplo.pdf')}`); }

    console.log(`\n${total - falhas}/${total} testes passaram`);
    process.exit(falhas ? 1 : 0);
})();
