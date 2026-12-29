import crypto from 'crypto';
import jwt from 'jsonwebtoken';

/**
 * As videochamadas correm no nosso próprio Jitsi, no VPS (meet.topconsultores.pt,
 * em /opt/jitsi-meet). Antes era o meet.jit.si público: quando ele caía, ninguém
 * conseguia ter reuniões, e não havia nada a fazer do nosso lado.
 *
 * Só o BusinessOS abre salas. Quem entra pela própria reunião no sistema leva um
 * token assinado (JWT) que lhe dá direito a abrir aquela sala; quem entra pelo
 * link de convite entra sem token e fica à espera até o anfitrião chegar. Assim
 * ninguém de fora usa o servidor para as reuniões dele.
 *
 * A gravação para a ata não muda: continua a ser feita pela página da reunião,
 * com o separador do Jitsi partilhado com áudio.
 */
const DOMINIO = process.env.JITSI_DOMINIO || 'meet.topconsultores.pt';
const APP_ID = 'businessos';

/**
 * A chave que assina os tokens. Sai do JWT_SECRET por HMAC (só de ida: quem a
 * conhecer não chega ao JWT_SECRET), e no servidor do Jitsi está a mesma conta
 * feita (JWT_APP_SECRET no .env). Se o JWT_SECRET mudar, o .env do Jitsi tem de
 * ser refeito, ou define-se JITSI_APP_SECRET aqui com o valor de lá.
 */
function segredo(): string {
    if (process.env.JITSI_APP_SECRET) return process.env.JITSI_APP_SECRET;
    if (!process.env.JWT_SECRET) {
        console.warn('[JitsiService] Sem JWT_SECRET nem JITSI_APP_SECRET — o anfitrião não vai conseguir abrir a sala.');
    }
    return crypto.createHmac('sha256', process.env.JWT_SECRET || '').update('jitsi-businessos').digest('hex');
}

export class JitsiService {
    public static criarSala(nomeInterno: string): { roomName: string; url: string } {
        return { roomName: nomeInterno, url: `https://${DOMINIO}/${nomeInterno}` };
    }

    /**
     * O link guardado na reunião, a apontar para o servidor de agora. As
     * reuniões marcadas antes da mudança ficaram com o meet.jit.si.
     */
    public static linkActual(link: string | null | undefined): string | null {
        if (!link) return null;
        return link.replace(/^https:\/\/meet\.jit\.si\//, `https://${DOMINIO}/`);
    }

    /** O link do anfitrião: a sala com o token que lhe dá direito a abri-la. */
    public static linkAnfitriao(link: string | null | undefined): string | null {
        const actual = JitsiService.linkActual(link);
        if (!actual) return null;
        const url = new URL(actual);
        const sala = decodeURIComponent(url.pathname.replace(/^\//, '')).toLowerCase();
        const token = jwt.sign(
            { aud: 'jitsi', iss: APP_ID, sub: '*', room: sala },
            segredo(),
            { algorithm: 'HS256', expiresIn: '24h' }
        );
        url.search = `jwt=${token}`;
        url.hash = '';
        return url.toString();
    }
}
