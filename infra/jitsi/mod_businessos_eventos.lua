-- BusinessOS: regista, sala a sala, quem entra, quem sai e quem fala, e
-- envia tudo ao backend do BusinessOS. É com isto que a ata põe o nome certo
-- em cada fala e faz a lista de presenças com as horas de entrada e saída.
--
-- "Quem fala" é o orador principal que o próprio Jitsi já calcula (o que põe
-- a pessoa em destaque no ecrã): cada vez que alguém passa a ser o orador
-- principal, o browser dessa pessoa avisa o componente speakerstats. Este
-- módulo ouve esse aviso sem o consumir — o speakerstats continua igual.
--
-- Carrega-se na MUC principal (XMPP_MUC_MODULES=businessos_eventos no .env).
-- Os eventos seguem em lotes a cada 5 segundos, assinados com HMAC-SHA256 do
-- JWT_APP_SECRET (o segredo dos links de anfitrião, que o backend também sabe
-- calcular — ver backend/src/services/JitsiService.ts). Se o backend não
-- responder, ficam em memória e seguem no envio seguinte.
--
-- No VPS: /opt/jitsi-meet/config/prosody/prosody-plugins-custom/.
-- Nada aqui pode estragar uma chamada: tudo corre protegido por pcall.

local util = module:require "util";
local is_healthcheck_room = util.is_healthcheck_room;
local process_host_module = util.process_host_module;
local get_room_from_jid = util.get_room_from_jid;
local room_jid_match_rewrite = util.room_jid_match_rewrite;
local is_admin = util.is_admin;
local is_jibri = util.is_jibri;
local is_transcriber = util.is_transcriber;
local jid = require "util.jid";
local http = require "net.http";
local json = require "cjson.safe";
local socket = require "socket";
local hmac_sha256 = require "util.hashes".hmac_sha256;
local iguais = require "util.hashes".equals;

local URL = os.getenv("BUSINESSOS_EVENTOS_URL") or "https://api.business.topconsultores.pt/api/public/jitsi/eventos";
local SEGREDO = os.getenv("JWT_APP_SECRET");
local DOMINIO = module:get_option_string("muc_mapper_domain_base", "meet.jitsi");
local SPEAKERSTATS = "speakerstats." .. DOMINIO;
local INTERVALO = 5;           -- segundos entre envios
local POR_LOTE = 500;
local MAXIMO_EM_FILA = 20000;  -- backend em baixo muito tempo: os novos deixam de entrar

if not SEGREDO or SEGREDO == "" then
    module:log("error", "Sem JWT_APP_SECRET: os eventos não podem ser assinados; o módulo fica parado.");
    return;
end

local fila = {};
local a_enviar = false;
local avisou_cheia = false;
local nomes = {};              -- [sala][participante] = último nome conhecido

local function agora()
    return math.floor(socket.gettime() * 1000);
end

local function nome_de(occupant)
    local presenca = occupant and occupant:get_presence();
    return presenca and presenca:get_child_text("nick", "http://jabber.org/protocol/nick") or nil;
end

-- Fica de fora o que não é uma pessoa: o jicofo (focus), gravadores,
-- transcritores e contas de administração.
local function e_pessoa(occupant)
    if not occupant or not occupant.nick then return false end
    if jid.resource(occupant.nick) == "focus" then return false end
    if is_admin(occupant.bare_jid) or is_jibri(occupant) or is_transcriber(occupant.jid) then return false end
    return true;
end

-- Quem entrou com token (o link de anfitrião do BusinessOS) fica no domínio
-- principal; os convidados ficam em guest.<domínio>.
local function e_anfitriao(occupant)
    return jid.host(occupant.bare_jid) == DOMINIO;
end

local function registar(room, tipo, occupant, extra)
    if is_healthcheck_room(room.jid) then return end
    local sala = jid.node(room.jid);
    if not sala then return end
    if #fila >= MAXIMO_EM_FILA then
        if not avisou_cheia then
            module:log("warn", "Fila de eventos cheia (%d): os novos não entram até o backend responder.", #fila);
            avisou_cheia = true;
        end
        return;
    end
    local e = { t = agora(), sala = sala, tipo = tipo };
    if occupant then
        e.participante = jid.resource(occupant.nick);
        e.nome = nome_de(occupant);
        e.anfitriao = e_anfitriao(occupant);
    end
    if extra then
        for k, v in pairs(extra) do e[k] = v end
    end
    fila[#fila + 1] = e;
end

local inicio_envio = 0;

local function enviar()
    -- Um pedido que nunca respondeu não pode prender a fila para sempre.
    if a_enviar and agora() - inicio_envio > 60000 then a_enviar = false end
    if a_enviar or #fila == 0 then return end
    inicio_envio = agora();
    local n = math.min(POR_LOTE, #fila);
    local lote = {};
    for i = 1, n do lote[i] = fila[i] end
    local corpo = json.encode({ enviado_em = agora(), eventos = lote });
    if not corpo then
        module:log("error", "Não foi possível codificar %d eventos; saem da fila.", n);
        local resto = {};
        for i = n + 1, #fila do resto[#resto + 1] = fila[i] end
        fila = resto;
        return;
    end
    a_enviar = true;
    http.request(URL, {
        method = "POST",
        body = corpo,
        headers = {
            ["Content-Type"] = "application/json",
            ["X-BusinessOS-Assinatura"] = hmac_sha256(SEGREDO, corpo, true),
        },
    }, function(_, codigo)
        a_enviar = false;
        if codigo == 200 then
            -- Os n primeiros são os que foram: a fila só cresce no fim.
            local resto = {};
            for i = n + 1, #fila do resto[#resto + 1] = fila[i] end
            fila = resto;
            avisou_cheia = false;
        else
            module:log("warn", "O backend respondeu %s aos eventos; %d ficam em fila.", tostring(codigo), #fila);
        end
    end);
end

local function protegido(nome, f)
    return function(event)
        local ok, erro = pcall(f, event);
        if not ok then module:log("error", "%s: %s", nome, tostring(erro)) end
        -- nil: o evento segue para os outros módulos
    end
end

module:hook("muc-occupant-joined", protegido("entrou", function(event)
    local room, occupant = event.room, event.occupant;
    if not e_pessoa(occupant) then return end
    registar(room, "entrou", occupant);
    nomes[room.jid] = nomes[room.jid] or {};
    nomes[room.jid][jid.resource(occupant.nick)] = nome_de(occupant) or false;
end), -2);

module:hook("muc-occupant-pre-leave", protegido("saiu", function(event)
    local room, occupant = event.room, event.occupant;
    if not e_pessoa(occupant) then return end
    registar(room, "saiu", occupant);
    if nomes[room.jid] then nomes[room.jid][jid.resource(occupant.nick)] = nil end
end), -2);

-- O nome pode mudar a meio (a pessoa escreve-o depois de entrar).
module:hook("muc-broadcast-presence", protegido("nome", function(event)
    local room, occupant = event.room, event.occupant;
    if not e_pessoa(occupant) or not nomes[room.jid] then return end
    local quem = jid.resource(occupant.nick);
    local antes = nomes[room.jid][quem];
    if antes == nil then return end -- ainda não entrou (a presença vem antes do "entrou")
    local nome = nome_de(occupant) or false;
    if nome ~= antes then
        nomes[room.jid][quem] = nome;
        registar(room, "nome", occupant);
    end
end), -2);

module:hook("muc-room-destroyed", protegido("fim", function(event)
    local room = event.room;
    registar(room, "fim");
    nomes[room.jid] = nil;
    enviar();
end), 2);

-- Quem fala: o aviso de "passei a ser o orador principal" que cada browser
-- manda ao speakerstats.
process_host_module(SPEAKERSTATS, function(host_module)
    host_module:hook("message/host", protegido("fala", function(event)
        local stanza = event.stanza;
        if stanza.attr.type == "error" then return end
        local s = stanza:get_child("speakerstats", "http://jitsi.org/jitmeet");
        if not s or not s.attr.room or #s.attr.room > 2047 then return end
        local room = get_room_from_jid(room_jid_match_rewrite(s.attr.room));
        if not room then return end
        local occupant = room:get_occupant_by_real_jid(stanza.attr.from);
        if not e_pessoa(occupant) then return end
        registar(room, "fala", occupant, { silencio = s.attr.silence == "true" });
    end), 10);
    module:log("info", "A ouvir o orador principal em %s", SPEAKERSTATS);
end);

-- "Terminar" no BusinessOS fecha a sala para todos: o backend chama
-- POST https://<domínio>/businessos/terminar (o nginx do Jitsi encaminha
-- para aqui) com {"sala": "...", "enviado_em": ms}, assinado como os eventos.
-- Quem estiver na chamada vê "A reunião terminou".
module:depends("http");
module:provides("http", {
    default_path = "/businessos";
    route = {
        ["POST /terminar"] = function(event)
            local pedido = event.request;
            local corpo = pedido.body or "";
            local assinatura = pedido.headers["x_businessos_assinatura"] or pedido.headers["x-businessos-assinatura"] or "";
            if not iguais(assinatura, hmac_sha256(SEGREDO, corpo, true)) then return 401 end
            local dados = json.decode(corpo);
            if type(dados) ~= "table" or type(dados.sala) ~= "string" or type(dados.enviado_em) ~= "number"
                or math.abs(agora() - dados.enviado_em) > 600000 then
                return 400;
            end
            local sala = dados.sala:lower();
            if not sala:match("^[a-z0-9][a-z0-9._-]*$") then return 400 end
            local room = get_room_from_jid(sala .. "@" .. module.host);
            if not room then return 404 end
            room:destroy(nil, "A reunião terminou.");
            module:log("info", "Sala %s fechada a pedido do BusinessOS", sala);
            return 200;
        end;
    };
});

module:add_timer(INTERVALO, function()
    local ok, erro = pcall(enviar);
    if not ok then
        a_enviar = false;
        module:log("error", "envio: %s", tostring(erro));
    end
    return INTERVALO;
end);

module:log("info", "Eventos de reunião para o BusinessOS: %s", URL);
