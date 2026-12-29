import PDFDocument from 'pdfkit';
import type { AtaEstruturada } from './AtaReuniaoService';
import type { Presenca } from './TranscricaoReuniaoService';

/**
 * O PDF da ata, no formato das atas das grandes empresas: cabeçalho com a
 * empresa e o número da ata, abertura formal, presenças, ordem de trabalhos,
 * desenvolvimento de cada ponto com as deliberações, plano de ação,
 * encerramento e assinaturas; rodapé com a página em todas as folhas.
 *
 * Atas antigas (sem a estrutura nova) saem com o resumo, os pontos e as
 * tarefas que tinham.
 *
 * PDF 1.4 sem compressão, como os outros do sistema: é o que o módulo de
 * Documentos consegue ler para a pesquisa.
 */

export interface DadosAtaPdf {
    reuniao: {
        id: string; titulo: string; data_hora: string;
        inicio_real?: string | null; fim_real?: string | null;
        ata?: AtaEstruturada | null; ata_numero?: number | null; ata_ano?: number | null;
        presencas?: Presenca[] | null;
        resumo_ia?: string | null; pontos_altos?: any; pontos_baixos?: any; recomendacoes?: any;
    };
    tarefas: Array<{ descricao: string; responsavel?: string | null; prazo?: string | null; prazo_data?: string | null; a_confirmar?: boolean | null }>;
    empresa: { nome: string; nif?: string; morada?: string; telefone?: string; logo?: string; posicaoLogo?: string };
    fuso: string;
}

const TINTA = '#202124', CINZA = '#5f6368', CLARO = '#80868b', LINHA = '#dadce0', FUNDO = '#f1f3f4', DESTAQUE = '#1a56b8';
const MARGEM = 56;

const lista = (v: any): string[] => {
    if (Array.isArray(v)) return v.map(String).filter(s => s.trim());
    if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p.map(String).filter(s => s.trim()) : []; } catch { return []; } }
    return [];
};

export function numeroDaAta(r: DadosAtaPdf['reuniao']): string | null {
    return r.ata_numero ? `${r.ata_numero}/${r.ata_ano || new Date(r.data_hora).getFullYear()}` : null;
}

export class AtaPdfService {
    public static gerar(d: DadosAtaPdf): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ size: 'A4', margins: { top: MARGEM, bottom: MARGEM + 18, left: MARGEM, right: MARGEM }, pdfVersion: '1.4', compress: false, bufferPages: true, info: { Title: `Ata — ${d.reuniao.titulo}`, Author: d.empresa.nome } });
                const partes: Buffer[] = [];
                doc.on('data', c => partes.push(c));
                doc.on('end', () => resolve(Buffer.concat(partes)));
                doc.on('error', reject);
                AtaPdfService.desenhar(doc, d);
                doc.end();
            } catch (e) {
                reject(e);
            }
        });
    }

    private static desenhar(doc: PDFKit.PDFDocument, d: DadosAtaPdf) {
        const { reuniao: r, empresa, fuso } = d;
        const ata = r.ata && r.ata.versao === 2 ? r.ata : null;
        const largura = doc.page.width - MARGEM * 2;
        const fundo = () => doc.page.height - doc.page.margins.bottom;
        const inicio = new Date(r.inicio_real || r.data_hora);
        const fim = r.fim_real ? new Date(r.fim_real) : null;
        const hora = (t: Date) => t.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: fuso });
        const dataLonga = inicio.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: fuso });
        const numero = numeroDaAta(r);
        const presencas = Array.isArray(r.presencas) ? r.presencas : [];
        const presidente = presencas.find(p => p.papel === 'Anfitrião')?.nome || null;

        const espaco = (h: number) => { if (doc.y + h > fundo()) doc.addPage(); };
        const titulo = (t: string) => {
            espaco(60);
            doc.moveDown(0.8);
            doc.font('Helvetica-Bold').fontSize(11).fillColor(TINTA).text(t.toUpperCase(), MARGEM, doc.y, { width: largura, characterSpacing: 0.4 });
            const y = doc.y + 3;
            doc.moveTo(MARGEM, y).lineTo(MARGEM + largura, y).lineWidth(0.6).strokeColor(LINHA).stroke();
            doc.y = y + 8;
        };
        const paragrafo = (t: string, opcoes: any = {}) => {
            for (const p of String(t || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean)) {
                espaco(30);
                doc.font(opcoes.font || 'Helvetica').fontSize(opcoes.size || 10).fillColor(opcoes.cor || TINTA)
                    .text(p, MARGEM + (opcoes.recuo || 0), doc.y, { width: largura - (opcoes.recuo || 0), align: 'justify', lineGap: 2.5 });
                doc.moveDown(0.55);
            }
        };
        const marcas = (itens: string[], recuo = 0) => {
            for (const item of itens) {
                espaco(24);
                const y = doc.y;
                doc.font('Helvetica').fontSize(10).fillColor(TINTA).text('•', MARGEM + recuo, y, { width: 10 });
                doc.text(item, MARGEM + recuo + 12, y, { width: largura - recuo - 12, align: 'justify', lineGap: 2 });
                doc.moveDown(0.3);
            }
        };
        const tabela = (colunas: Array<{ titulo: string; largura: number }>, linhas: string[][]) => {
            const cabecalho = () => {
                const y = doc.y;
                doc.rect(MARGEM, y, largura, 18).fill(FUNDO);
                let x = MARGEM;
                doc.font('Helvetica-Bold').fontSize(8).fillColor(CINZA);
                for (const c of colunas) { doc.text(c.titulo.toUpperCase(), x + 6, y + 5.5, { width: c.largura - 12, characterSpacing: 0.3 }); x += c.largura; }
                doc.y = y + 18;
            };
            espaco(40);
            cabecalho();
            for (const linha of linhas) {
                doc.font('Helvetica').fontSize(9.5);
                const altura = Math.max(...linha.map((t, i) => doc.heightOfString(t || '—', { width: colunas[i].largura - 12, lineGap: 1.5 }))) + 10;
                if (doc.y + altura > fundo()) { doc.addPage(); cabecalho(); }
                const y = doc.y;
                let x = MARGEM;
                linha.forEach((t, i) => {
                    doc.font('Helvetica').fontSize(9.5).fillColor(TINTA).text(t || '—', x + 6, y + 5, { width: colunas[i].largura - 12, lineGap: 1.5 });
                    x += colunas[i].largura;
                });
                doc.moveTo(MARGEM, y + altura).lineTo(MARGEM + largura, y + altura).lineWidth(0.5).strokeColor(LINHA).stroke();
                doc.y = y + altura;
            }
            doc.moveDown(0.6);
        };

        // ─── Cabeçalho ───────────────────────────────────────────────────────
        let yTopo = MARGEM;
        const logo = empresa.logo && /^data:image\/(png|jpe?g);base64,/.test(empresa.logo) ? Buffer.from(empresa.logo.split(',')[1], 'base64') : null;
        if (logo) {
            try { doc.image(logo, MARGEM, yTopo, { fit: [130, 44] }); yTopo += 50; } catch { /* logótipo ilegível: segue sem ele */ }
        }
        doc.font('Helvetica-Bold').fontSize(logo ? 10.5 : 14).fillColor(TINTA).text(empresa.nome, MARGEM, yTopo, { width: largura - 150 });
        const dadosEmpresa = [empresa.morada, empresa.nif ? `NIF ${empresa.nif}` : '', empresa.telefone].filter(Boolean).join(' · ');
        if (dadosEmpresa) doc.font('Helvetica').fontSize(8.5).fillColor(CLARO).text(dadosEmpresa, MARGEM, doc.y + 2, { width: largura - 150 });
        const yFimEmpresa = doc.y;
        doc.font('Helvetica-Bold').fontSize(11).fillColor(DESTAQUE).text(numero ? `ATA N.º ${numero}` : 'ATA', MARGEM + largura - 150, MARGEM, { width: 150, align: 'right' });
        doc.font('Helvetica').fontSize(8.5).fillColor(CLARO).text(inicio.toLocaleDateString('pt-PT', { timeZone: fuso }), MARGEM + largura - 150, doc.y + 2, { width: 150, align: 'right' });
        doc.y = Math.max(yFimEmpresa, doc.y) + 14;
        doc.moveTo(MARGEM, doc.y).lineTo(MARGEM + largura, doc.y).lineWidth(1.2).strokeColor(TINTA).stroke();
        doc.y += 18;

        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(CINZA).text('ATA DA REUNIÃO', MARGEM, doc.y, { width: largura, characterSpacing: 1 });
        doc.font('Helvetica-Bold').fontSize(18).fillColor(TINTA).text(ata?.titulo || r.titulo || 'Reunião', MARGEM, doc.y + 4, { width: largura });
        doc.moveDown(0.8);

        // Ficha da reunião.
        const ficha: Array<[string, string]> = [
            ['Data', dataLonga.charAt(0).toUpperCase() + dataLonga.slice(1)],
            ['Hora', fim ? `${hora(inicio)} – ${hora(fim)}` : hora(inicio)],
            ['Local', 'Videoconferência'],
        ];
        if (presidente) ficha.push(['Presidência', presidente]);
        ficha.push(['Redação', 'BusinessOS, a partir da gravação da reunião']);
        for (const [k, v] of ficha) {
            const y = doc.y;
            doc.font('Helvetica-Bold').fontSize(9).fillColor(CINZA).text(k, MARGEM, y, { width: 90 });
            doc.font('Helvetica').fontSize(9.5).fillColor(TINTA).text(v, MARGEM + 90, y, { width: largura - 90 });
            doc.y = Math.max(doc.y, y + 13) + 2;
        }
        doc.moveDown(0.6);

        if (ata) {
            // Abertura formal.
            const dia = Number(inicio.toLocaleDateString('pt-PT', { day: 'numeric', timeZone: fuso }));
            const mes = inicio.toLocaleDateString('pt-PT', { month: 'long', timeZone: fuso });
            const ano = inicio.toLocaleDateString('pt-PT', { year: 'numeric', timeZone: fuso });
            const pontos = ata.ordem_trabalhos;
            paragrafo(`${dia === 1 ? 'Ao primeiro dia' : `Aos ${dia} dias`} do mês de ${mes} de ${ano}, pelas ${hora(inicio).replace(':', 'h')}, realizou-se por videoconferência uma reunião de ${empresa.nome}${presidente ? `, sob a presidência de ${presidente}` : ''}, com a presença das pessoas abaixo indicadas${pontos.length ? ', para tratar da ordem de trabalhos que se segue' : ''}.`);
        }

        // ─── 1. Presenças ────────────────────────────────────────────────────
        let n = 1;
        if (presencas.length) {
            titulo(`${n++}. Presenças`);
            tabela(
                [{ titulo: 'Nome', largura: largura * 0.44 }, { titulo: 'Qualidade', largura: largura * 0.24 }, { titulo: 'Entrada', largura: largura * 0.16 }, { titulo: 'Saída', largura: largura * 0.16 }],
                presencas.map(p => [p.nome, p.papel === 'Anfitrião' ? 'Presidência' : p.papel === 'Equipa' ? 'Equipa da empresa' : 'Convidado', p.entrou ? hora(new Date(p.entrou)) : '—', p.saiu ? hora(new Date(p.saiu)) : '—']),
            );
        }

        if (ata) {
            // ─── 2. Ordem de trabalhos ───────────────────────────────────────
            if (ata.ordem_trabalhos.length) {
                titulo(`${n++}. Ordem de trabalhos`);
                ata.ordem_trabalhos.forEach((p, i) => {
                    espaco(20);
                    doc.font('Helvetica').fontSize(10).fillColor(TINTA).text(`Ponto ${i + 1}. ${p.titulo}`, MARGEM, doc.y, { width: largura });
                    doc.moveDown(0.25);
                });
            }

            // ─── 3. Sumário ──────────────────────────────────────────────────
            if (ata.resumo) {
                titulo(`${n++}. Sumário`);
                paragrafo(ata.resumo);
            }

            // ─── 4. Desenvolvimento dos trabalhos ────────────────────────────
            if (ata.ordem_trabalhos.length) {
                titulo(`${n++}. Desenvolvimento dos trabalhos`);
                ata.ordem_trabalhos.forEach((p, i) => {
                    espaco(50);
                    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(TINTA).text(`Ponto ${i + 1}. ${p.titulo}`, MARGEM, doc.y, { width: largura });
                    doc.moveDown(0.35);
                    paragrafo(p.discussao);
                    if (p.deliberacoes.length) {
                        espaco(30);
                        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(DESTAQUE).text(p.deliberacoes.length === 1 ? 'Deliberação' : 'Deliberações', MARGEM, doc.y, { width: largura });
                        doc.moveDown(0.2);
                        marcas(p.deliberacoes);
                    }
                    doc.moveDown(0.4);
                });
            }
        } else if (r.resumo_ia) {
            titulo(`${n++}. Resumo`);
            paragrafo(r.resumo_ia);
        }

        // ─── Plano de ação ───────────────────────────────────────────────────
        titulo(`${n++}. Plano de ação`);
        if (d.tarefas.length) {
            const algumaAConfirmar = d.tarefas.some(t => t.a_confirmar);
            tabela(
                [{ titulo: 'N.º', largura: 30 }, { titulo: 'Ação', largura: largura - 30 - 130 - 80 }, { titulo: 'Responsável', largura: 130 }, { titulo: 'Prazo', largura: 80 }],
                d.tarefas.map((t, i) => [
                    String(i + 1),
                    t.descricao + (t.a_confirmar ? ' *' : ''),
                    !t.responsavel || t.responsavel === 'Não definido' ? 'Por definir' : t.responsavel,
                    t.prazo_data ? `${t.prazo_data.slice(8, 10)}/${t.prazo_data.slice(5, 7)}/${t.prazo_data.slice(0, 4)}` : (!t.prazo || t.prazo === 'Sem prazo' ? 'Sem prazo' : t.prazo),
                ]),
            );
            if (algumaAConfirmar) paragrafo('* Responsável ou prazo deduzido da conversa: a confirmar com os intervenientes.', { size: 8.5, cor: CLARO });
        } else {
            paragrafo('Não ficaram ações atribuídas nesta reunião.', { cor: CINZA });
        }

        // ─── Outras notas ────────────────────────────────────────────────────
        const relevantes = ata ? ata.pontos_relevantes : lista(r.pontos_altos);
        const atencao = ata ? ata.pontos_atencao : lista(r.pontos_baixos);
        const recomendacoes = ata ? ata.recomendacoes : lista(r.recomendacoes);
        const blocos: Array<[string, string[]]> = [['Pontos relevantes', relevantes], ['Pontos de atenção', atencao], ['Recomendações', recomendacoes]];
        if (ata) blocos.push(['Assuntos pendentes', ata.assuntos_pendentes]);
        for (const [t, itens] of blocos) {
            if (!itens.length) continue;
            titulo(`${n++}. ${t}`);
            marcas(itens);
        }
        if (ata?.proxima_reuniao?.combinada) {
            titulo(`${n++}. Próxima reunião`);
            const pr = ata.proxima_reuniao;
            const quando = pr.data ? `${pr.data.slice(8, 10)}/${pr.data.slice(5, 7)}/${pr.data.slice(0, 4)}${pr.hora ? `, às ${pr.hora.replace(':', 'h')}` : ''}` : 'Data a combinar';
            paragrafo(`${quando}.${pr.nota ? ` ${pr.nota}` : ''}`);
        }

        // ─── Encerramento e assinaturas ──────────────────────────────────────
        if (ata) {
            titulo('Encerramento');
            paragrafo(`Nada mais havendo a tratar, ${fim ? `foi encerrada a reunião pelas ${hora(fim).replace(':', 'h')}` : 'foi encerrada a reunião'}, da qual se lavrou a presente ata que, depois de lida e aprovada, vai ser assinada.`);
        }
        espaco(90);
        doc.moveDown(2);
        const yAss = doc.y + 30;
        const metade = (largura - 40) / 2;
        [[presidente ? 'A Presidência' : 'O Responsável', presidente || ''], ['O Secretariado', '']].forEach(([cargo, nome], i) => {
            const x = MARGEM + i * (metade + 40);
            doc.moveTo(x, yAss).lineTo(x + metade, yAss).lineWidth(0.6).strokeColor(CINZA).stroke();
            doc.font('Helvetica').fontSize(9).fillColor(CINZA).text(cargo, x, yAss + 5, { width: metade, align: 'center' });
            if (nome) doc.font('Helvetica').fontSize(9).fillColor(TINTA).text(nome, x, yAss + 17, { width: metade, align: 'center' });
        });
        doc.y = yAss + 36;

        // ─── Rodapé em todas as páginas ──────────────────────────────────────
        const paginas = doc.bufferedPageRange();
        for (let i = 0; i < paginas.count; i++) {
            doc.switchToPage(paginas.start + i);
            const margemAntes = doc.page.margins.bottom;
            doc.page.margins.bottom = 0;
            const y = doc.page.height - MARGEM + 14;
            doc.moveTo(MARGEM, y - 6).lineTo(MARGEM + largura, y - 6).lineWidth(0.5).strokeColor(LINHA).stroke();
            doc.font('Helvetica').fontSize(7.5).fillColor(CLARO)
                .text(`${numero ? `Ata n.º ${numero} · ` : ''}${(ata?.titulo || r.titulo || '').slice(0, 80)}`, MARGEM, y, { width: largura * 0.7, lineBreak: false });
            doc.text(`Página ${i + 1} de ${paginas.count}`, MARGEM + largura * 0.7, y, { width: largura * 0.3, align: 'right', lineBreak: false });
            doc.page.margins.bottom = margemAntes;
        }
    }
}
