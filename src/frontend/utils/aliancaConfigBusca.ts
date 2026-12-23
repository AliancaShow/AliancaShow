// Configuracoes > "Buscar ajuste" (leva 44): o indice do que a pagina tem. `ajuste` e o data-ajuste da linha (AliancaCfgLinha): a busca abre a
// secao, rola ate a linha e a deixa marcada. A guarda aliancaConfigBusca.test.ts reprova item sem linha e linha sem item.
import type { SettingsTabs } from "../../types/Tabs"
import type { Secao } from "./aliancaConfigSecao"

export type Ajuste = {
    ajuste: string
    nome: string
    secao: Secao
    /** a chave antiga que um perfil pode esconder */
    chave: SettingsTabs
    /** outras palavras que a pessoa usaria */
    tambem?: string
    /** so existe em tela de slides / de retorno: a busca escolhe uma tela que tenha a linha */
    papel?: "slides" | "retorno"
    /** so existe em tela com janela (nao em NDI pura) */
    janela?: true
}

const T: Pick<Ajuste, "secao" | "chave"> = {
    secao: "telas",
    chave: "display_settings"
}
const V: Pick<Ajuste, "secao" | "chave"> = { secao: "telas", chave: "styles" }
const C: Pick<Ajuste, "secao" | "chave"> = {
    secao: "conexoes",
    chave: "connection"
}
const P: Pick<Ajuste, "secao" | "chave"> = {
    secao: "preferencias",
    chave: "general"
}

export const AJUSTES: Ajuste[] = [
    {
        ...V,
        ajuste: "visual",
        nome: "Visual",
        tambem: "look aparência conjunto estilo"
    },
    {
        ...T,
        ajuste: "nova-tela",
        nome: "Nova tela",
        tambem: "criar saída adicionar monitor"
    },
    {
        ...T,
        ajuste: "identificar",
        nome: "Mostrar números nas telas",
        tambem: "identificar monitores"
    },
    {
        ...V,
        ajuste: "modelo-letra",
        nome: "Modelo da letra",
        tambem: "música template",
        papel: "slides"
    },
    {
        ...V,
        ajuste: "modelo-biblia",
        nome: "Modelo da Bíblia",
        tambem: "versículo template",
        papel: "slides"
    },
    {
        ...V,
        ajuste: "modelo-palco",
        nome: "Modelo do palco",
        tambem: "retorno layout stage",
        papel: "retorno"
    },
    {
        ...V,
        ajuste: "segunda-lingua",
        nome: "Segunda língua",
        tambem: "inglês espanhol tradução",
        papel: "slides"
    },
    {
        ...V,
        ajuste: "camada-fundo",
        nome: "Fundo",
        tambem: "vídeo imagem camada",
        papel: "slides"
    },
    {
        ...V,
        ajuste: "camada-letra",
        nome: "Letra",
        tambem: "texto slide camada",
        papel: "slides"
    },
    {
        ...V,
        ajuste: "camada-avisos",
        nome: "Chamadas e avisos",
        tambem: "sobreposição overlay camada",
        papel: "slides"
    },
    {
        ...V,
        ajuste: "cor-fundo",
        nome: "Cor do fundo",
        tambem: "alpha chroma obs transparente",
        papel: "slides"
    },
    { ...T, ajuste: "nome-tela", nome: "Nome da tela", tambem: "renomear" },
    {
        ...T,
        ajuste: "papel",
        nome: "Mostra",
        tambem: "slides retorno palco"
    },
    {
        ...T,
        ajuste: "principal",
        nome: "Tela principal",
        tambem: "saída principal grande",
        papel: "slides"
    },
    { ...T, ajuste: "ligada", nome: "Ligada", tambem: "habilitar desligar tela" },
    {
        ...T,
        ajuste: "monitor",
        nome: "Monitor",
        tambem: "projetor led posição tela de saída cortar bordas travar",
        janela: true
    },
    {
        ...T,
        ajuste: "ndi",
        nome: "NDI",
        tambem: "rede obs transmissão grupos quadros",
        papel: "slides"
    },
    {
        ...T,
        ajuste: "transmissao",
        nome: "Transmissão pela internet",
        tambem: "rtmp webrtc youtube live stream codificador",
        papel: "slides"
    },
    {
        ...T,
        ajuste: "blackmagic",
        nome: "Placa Blackmagic",
        tambem: "decklink sdi",
        papel: "slides"
    },
    {
        ...T,
        ajuste: "proporcao",
        nome: "Proporção",
        tambem: "16:9 4:3 formato posição sobra",
        papel: "slides"
    },
    {
        ...T,
        ajuste: "tamanho-letra",
        nome: "Tamanho da letra",
        tambem: "fonte",
        papel: "slides"
    },
    {
        ...T,
        ajuste: "linhas",
        nome: "Linhas por vez",
        tambem: "máximo de linhas",
        papel: "slides"
    },
    {
        ...T,
        ajuste: "encaixe",
        nome: "Fotos e vídeos",
        tambem: "encaixar preencher esticar desfocar",
        papel: "slides"
    },
    {
        ...T,
        ajuste: "por-cima",
        nome: "Sempre por cima",
        tambem: "janela frente",
        janela: true
    },
    {
        ...T,
        ajuste: "abrir-inicio",
        nome: "Ligar as telas ao abrir o programa",
        tambem: "iniciar automático"
    },
    {
        ...T,
        ajuste: "cursor",
        nome: "Esconder o mouse nas telas",
        tambem: "cursor ponteiro"
    },

    {
        secao: "audio",
        chave: "audio",
        ajuste: "som-matriz",
        nome: "O que se ouve em cada lugar",
        tambem: "som caixas ndi microfone metrônomo playlist"
    },
    {
        secao: "audio",
        chave: "audio",
        ajuste: "som-mapa",
        nome: "Mapa de som",
        tambem: "canais volume atraso icecast roteamento"
    },
    {
        secao: "audio",
        chave: "audio",
        ajuste: "som-padrao",
        nome: "Voltar o som ao padrão",
        tambem: "resetar áudio"
    },

    { ...C, ajuste: "sirvo", nome: "Sirvo", tambem: "roteiro escala culto chat" },
    {
        ...C,
        ajuste: "celular",
        nome: "Celular da equipe",
        tambem: "aliançashow remote envio fotos"
    },
    {
        ...C,
        ajuste: "remote",
        nome: "Controlar pelo celular",
        tambem: "remoteshow senha porta qr"
    },
    {
        ...C,
        ajuste: "stage",
        nome: "Retorno em tablet ou TV",
        tambem: "stageshow palco"
    },
    {
        ...C,
        ajuste: "clicker",
        nome: "Passar slides pelo celular",
        tambem: "remote clicker"
    },
    {
        ...C,
        ajuste: "output_stream",
        nome: "Ver o telão no navegador",
        tambem: "outputshow"
    },
    {
        ...C,
        ajuste: "controller",
        nome: "Mesa de controle no navegador",
        tambem: "controlshow"
    },
    {
        ...C,
        ajuste: "obs",
        nome: "OBS Studio",
        tambem: "cenas transmissão ip porta"
    },
    {
        ...C,
        ajuste: "companion",
        nome: "Stream Deck e programas",
        tambem: "companion api websocket rest osc"
    },
    {
        ...C,
        ajuste: "servicos",
        nome: "Planning Center, ChurchApps e APlay",
        tambem: "provedor conteúdo"
    },

    { ...P, ajuste: "idioma", nome: "Idioma", tambem: "língua português inglês" },
    { ...P, ajuste: "relogio", nome: "Relógio de 24 horas", tambem: "hora" },
    {
        ...P,
        ajuste: "nomes-botoes",
        nome: "Mostrar nomes nos botões",
        tambem: "rótulos etiquetas"
    },
    { ...P, ajuste: "contraste", nome: "Alto contraste", tambem: "cores cheias" },
    {
        ...P,
        ajuste: "troca-fundo",
        nome: "Troca de fundo",
        tambem: "transição fade corte"
    },
    {
        ...P,
        ajuste: "setas",
        nome: "Setas passam para o próximo item",
        tambem: "último slide avançar"
    },
    { ...P, ajuste: "logo", nome: "Logo", tambem: "f6 imagem igreja" },
    {
        ...P,
        ajuste: "partes",
        nome: "Partes da música",
        tambem: "grupos verso refrão ponte cores"
    },
    {
        ...P,
        ajuste: "ficha",
        nome: "Informações da ficha",
        tambem: "metadados autor ccli"
    },
    { ...P, ajuste: "cores", nome: "Cores", tambem: "paleta" },
    { ...P, ajuste: "icones", nome: "Ícones", tambem: "" },
    {
        ...P,
        ajuste: "valores",
        nome: "Valores que mudam sozinhos",
        tambem: "dinâmicos relógio contador variáveis"
    },
    {
        ...P,
        ajuste: "comandos",
        nome: "Comandos para outros aparelhos",
        tambem: "emitters osc midi luz"
    },

    {
        secao: "sistema",
        chave: "files",
        ajuste: "backup",
        nome: "Último backup",
        tambem: "cópia fazer exportar"
    },
    {
        secao: "sistema",
        chave: "files",
        ajuste: "backup-auto",
        nome: "Backup automático",
        tambem: "cópia semanal"
    },
    {
        secao: "sistema",
        chave: "files",
        ajuste: "salvar",
        nome: "Salvar sozinho",
        tambem: "gravação automática autosave"
    },
    {
        secao: "sistema",
        chave: "files",
        ajuste: "restaurar",
        nome: "Voltar de um backup",
        tambem: "restaurar recuperar"
    },
    {
        secao: "sistema",
        chave: "files",
        ajuste: "pasta",
        nome: "Pasta dos dados",
        tambem: "local arquivos documentos"
    },
    {
        secao: "sistema",
        chave: "files",
        ajuste: "nuvem",
        nome: "Nuvem",
        tambem: "churchapps sincronizar drive"
    },
    {
        secao: "sistema",
        chave: "profiles",
        ajuste: "perfis",
        nome: "Perfis",
        tambem: "usuário voluntário permissão senha"
    },
    {
        secao: "sistema",
        chave: "other",
        ajuste: "sair",
        nome: "Perguntar antes de sair",
        tambem: "fechar confirmar"
    },
    {
        secao: "sistema",
        chave: "other",
        ajuste: "placa-video",
        nome: "Usar a placa de vídeo",
        tambem: "aceleração hardware gpu travar"
    },
    {
        secao: "sistema",
        chave: "other",
        ajuste: "registro",
        nome: "Registro de erros",
        tambem: "log quedas pasta programa"
    },
    {
        secao: "sistema",
        chave: "other",
        ajuste: "apagar-tudo",
        nome: "Apagar todas as configurações",
        tambem: "redefinir resetar zero"
    }
]

const semAcento = (t: string) =>
    t
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()

/** todas as palavras digitadas tem de comecar alguma palavra do ajuste; o que bate no nome vem antes do que so bate nas outras palavras */
export function buscarAjustes(texto: string, liberado: (a: Ajuste) => boolean = () => true, max = 12): Ajuste[] {
    const partes = semAcento(texto).split(/\s+/).filter(Boolean)
    if (!partes.length) return []
    const bate = (onde: string) => {
        const palavras = semAcento(onde).split(/[^a-z0-9:]+/)
        return partes.every((p) => palavras.some((w) => w.startsWith(p)))
    }
    const nota = (a: Ajuste) => (bate(a.nome) ? 0 : bate(`${a.nome} ${a.tambem || ""}`) ? 1 : 9)
    return AJUSTES.filter(liberado)
        .map((a, i) => ({ a, i, n: nota(a) }))
        .filter((x) => x.n < 9)
        .sort((x, y) => x.n - y.n || x.i - y.i)
        .slice(0, max)
        .map((x) => x.a)
}
