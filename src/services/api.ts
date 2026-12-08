import axios from 'axios';
import { ApiResponse, ProcessedCampaignData, PIInfo } from '../types/campaign';
import { parse } from 'date-fns';
import { toSlug } from '../utils/slug';

// Cada fonte de dados tem seu próprio layout de colunas, então cada uma
// precisa de um mapeador específico que converte uma linha em ProcessedCampaignData.
interface CampaignSource {
  url: string;
  mapRow: (row: string[]) => ProcessedCampaignData | null;
}

const parseNumber = (value: string): number => {
  if (!value || value === '') return 0;
  const cleaned = value.replace(/\./g, '').replace(',', '.');
  return parseFloat(cleaned) || 0;
};

const parseCurrency = (value: string): number => {
  if (!value || value === '') return 0;
  // Remove "R$" e espaços, depois processa como número
  const cleaned = value.replace('R$', '').trim().replace(/\./g, '').replace(',', '.');
  return parseFloat(cleaned) || 0;
};


const parseSearchDate = (dateString: string): Date => {
  try {
    if (!dateString) return new Date();
    // Formato dd/MM/yyyy (ex: "18/06/2025")
    if (dateString.includes('/')) {
      return parse(dateString, 'dd/MM/yyyy', new Date());
    }
    // Formato yyyy-MM-dd (fallback)
    return parse(dateString, 'yyyy-MM-dd', new Date());
  } catch {
    return new Date();
  }
};

const normalizeVeiculo = (veiculo: string): string => {
  const normalized = veiculo.trim();
  const lower = normalized.toLowerCase();
  if (lower === 'audience network' || lower === 'messenger' || lower === 'threads' || lower === 'unknown') {
    return 'Facebook';
  }
  // Grafias alternativas de Dailymotion já vistas em planilhas
  if (lower === 'dailymotion' || lower === 'daylimotion') {
    return 'Dailymotion';
  }
  return normalized;
};

// Layout "Consolidado" (índice → campo):
// [0] Nome Conta, [1] ID Conta, [2] Data, [3] Device, [4] Campaign Name, [5] Campaign ID,
// [6] Ad Group Name, [7] Ad group ID, [8] Ad Name, [9] Ad ID, [10] Ad Final URL,
// [11] Cost (Spend), [12] Impressions, [13] Clicks, [14] Video View, [15] Views 25%,
// [16] Views 50%, [17] Views 75%, [18] Views 100%, [19] VA, [20] Agência, [21] Veículo,
// [22] Número PI, [23] Tipo de Compra, [24] Investimento, [25] Formato, [26] Campanha,
// [27] Localização, [28] Cliente.
// Há planilhas sem a coluna Localização, em que Cliente cai em [27]; por isso o mapeador
// recebe a posição da coluna Cliente de cada fonte.
const createConsolidadoMapper = (clienteIndex: number) => (row: string[]): ProcessedCampaignData | null => {
  if (row.length < 14) return null;
  const numeroPi = row[22] || '';
  if (numeroPi === '#VALUE!') return null;

  // "VA" nesta planilha chega como percentual de visibilidade (ex.: "66.65%"),
  // não como contagem de engajamento — então não entra no total de engajamento.
  const vaRaw = row[19] || '';
  const engajamento = vaRaw.includes('%') ? 0 : parseNumber(vaRaw);

  return {
    date: parseSearchDate(row[2]),
    campaignName: row[4] || '',
    adSetName: row[6] || '',
    adName: row[8] || '',
    cost: parseCurrency(row[24]),
    impressions: parseNumber(row[12]),
    reach: 0,
    clicks: parseNumber(row[13]),
    videoViews: parseNumber(row[14]),
    videoViews25: parseNumber(row[15]),
    videoViews50: parseNumber(row[16]),
    videoViews75: parseNumber(row[17]),
    videoCompletions: parseNumber(row[18]),
    totalEngagements: engajamento,
    veiculo: normalizeVeiculo(row[21] || ''),
    tipoDeCompra: row[23] || '',
    videoEstaticoAudio: row[25] || '',
    image: '',
    campanha: row[26] || '',
    numeroPi,
    cliente: row[clienteIndex] || '',
    agencia: row[20] || ''
  };
};

// Para incluir um novo cliente da Nacional que tenha planilha própria, basta acrescentar
// a fonte aqui (com a posição da coluna Cliente daquela planilha).
const CAMPAIGN_SOURCES: CampaignSource[] = [
  // Nacional (Consolidado, com Localização em [27] e Cliente em [28])
  {
    url: 'https://nmbcoamazonia-api.vercel.app/google/sheets/1lpjCAUvnFJHiSTeMZKRangle24qu1wyo_d4F41yjdJQ/data?range=Consolidado',
    mapRow: createConsolidadoMapper(28)
  }
];

// O "Campaign Name" segue a nomenclatura da agência, com partes separadas por "_":
// [0] mês, [1] agência, [2] cliente, [3] campanha, [4] tipo, [5] objetivo, [6] etapa,
// [7] canal, [8] veículo, [9] número PI.
// ex.: dez_nacional_ministerio-da-saude_arboviroses-1_institucional_awareness_consideracao_advertising_dailymotion_131448
const NOME_CAMPANHA_AGENCIA = 1;
const NOME_CAMPANHA_CLIENTE = 2;
const NOME_CAMPANHA_CAMPANHA = 3;

const PALAVRAS_MINUSCULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

// "ministerio-da-saude" → "Ministerio da Saude"
const formatClienteFromSlug = (segment: string): string =>
  segment
    .split('-')
    .filter(Boolean)
    .map((word, i) => (i > 0 && PALAVRAS_MINUSCULAS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');

// "doação-de-orgãos" → "DOAÇÃO DE ORGÃOS" (mesma grafia em caixa alta da coluna Campanha)
const formatCampanhaFromSlug = (segment: string): string =>
  segment.split('-').filter(Boolean).join(' ').toUpperCase();

// Algumas linhas chegam com Cliente ou Campanha em branco. Nesses casos, o valor é
// deduzido do Campaign Name. Se o valor deduzido equivale (pelo slug) a um que já está
// preenchido em outra linha, usa-se a grafia da planilha, para que as linhas caiam no
// mesmo grupo (ex.: "ministerio-da-saude" → "Ministério da Saúde"). O sufixo numérico da
// campanha ("arboviroses-1") não aparece na coluna Campanha ("ARBOVIROSES") e é removido.
// Só se aplica quando o nome segue a nomenclatura da agência da própria linha.
const fillFromCampaignName = (rows: ProcessedCampaignData[]): ProcessedCampaignData[] => {
  const clientesConhecidos = new Map<string, string>();
  const campanhasConhecidas = new Map<string, string>();
  rows.forEach(row => {
    if (row.cliente) clientesConhecidos.set(toSlug(row.cliente), row.cliente);
    if (row.campanha) campanhasConhecidas.set(toSlug(row.campanha), row.campanha);
  });

  return rows.map(row => {
    if (row.cliente && row.campanha) return row;

    const parts = row.campaignName.split('_');
    if (parts.length <= NOME_CAMPANHA_CAMPANHA) return row;
    if (!row.agencia || toSlug(parts[NOME_CAMPANHA_AGENCIA]) !== toSlug(row.agencia)) return row;

    const clienteSegment = parts[NOME_CAMPANHA_CLIENTE];
    const campanhaSegment = parts[NOME_CAMPANHA_CAMPANHA].replace(/-\d+$/, '');

    return {
      ...row,
      cliente: row.cliente
        || clientesConhecidos.get(toSlug(clienteSegment))
        || formatClienteFromSlug(clienteSegment),
      campanha: row.campanha
        || campanhasConhecidas.get(toSlug(campanhaSegment))
        || formatCampanhaFromSlug(campanhaSegment)
    };
  });
};

export const fetchCampaignData = async (): Promise<ProcessedCampaignData[]> => {
  try {
    const responses = await Promise.allSettled(
      CAMPAIGN_SOURCES.map(source => axios.get<ApiResponse>(source.url))
    );

    const allData: ProcessedCampaignData[] = [];

    responses.forEach((response, index) => {
      if (response.status !== 'fulfilled') {
        console.error('Erro ao buscar fonte de campanhas:', CAMPAIGN_SOURCES[index].url, response.reason);
        return;
      }

      const { mapRow } = CAMPAIGN_SOURCES[index];
      const payload = response.value.data;

      if (payload.success && payload.data.values.length > 1) {
        payload.data.values.slice(1).forEach(row => {
          const mapped = mapRow(row);
          if (mapped) allData.push(mapped);
        });
      }
    });

    return fillFromCampaignName(allData);
  } catch (error) {
    console.error('Erro ao buscar dados das campanhas:', error);
    throw error;
  }
};

const PI_INFO_BASE_URL = 'https://nmbcoamazonia-api.vercel.app/google/sheets/1T35Pzw9ZA5NOTLHsTqMGZL5IEedpSGdZHJ2ElrqLs1M/data';
const PI_INFO_API_URL = `${PI_INFO_BASE_URL}?range=base`;
const PI_INFO_REPRESENTACAO_URL = `${PI_INFO_BASE_URL}?range=representacao`;

// [0] Agência, [1] Cliente, [2] Número PI, [3] Veículo, [4] Canal, [5] Formato,
// [6] Modelo Compra, [7] Valor Uni, [8] Desconto, [9] Valor Negociado, [10] Qtd,
// [11] TT Bruto, [12] Reaplicação, [13] Status, [14] Segmentação, [15] Alcance,
// [16] Inicio, [17] Fim, [18] Público, [19] Praça, [20] Objetivo
const mapBaseRow = (row: string[]): PIInfo => ({
  numeroPi: row[2] || '',
  veiculo: row[3] || '',
  canal: row[4] || '',
  formato: row[5] || '',
  modeloCompra: row[6] || '',
  valorNegociado: row[9] || '',
  quantidade: row[10] || '',
  totalBruto: row[11] || '',
  status: row[13] || '',
  segmentacao: row[14] || '',
  alcance: row[15] || '',
  inicio: row[16] || '',
  fim: row[17] || '',
  publico: row[18] || '',
  praca: row[19] || '',
  objetivo: row[20] || ''
});

const mapRepresentacaoRow = (row: string[]): PIInfo => ({
  numeroPi: row[2] || '',
  veiculo: row[3] || '',
  canal: '',
  formato: row[4] || '',
  modeloCompra: row[5] || '',
  valorNegociado: row[12] || '',
  quantidade: row[10] || '',
  totalBruto: row[14] || '',
  status: '',
  segmentacao: row[6] || '',
  alcance: row[7] || '',
  inicio: row[8] || '',
  fim: row[9] || '',
  publico: '',
  praca: row[15] || '',
  objetivo: row[16] || ''
});

export const fetchPIInfo = async (numeroPi: string): Promise<PIInfo[] | null> => {
  try {
    const normalizedPi = numeroPi.replace(/^0+/, '').replace(/\./g, '').replace(',', '.');

    const [baseRes, reprRes] = await Promise.allSettled([
      axios.get(PI_INFO_API_URL),
      axios.get(PI_INFO_REPRESENTACAO_URL)
    ]);

    const piInfo: PIInfo[] = [];

    if (baseRes.status === 'fulfilled' && baseRes.value.data.success && baseRes.value.data.data.values) {
      const rows: string[][] = baseRes.value.data.data.values.slice(1);
      rows
        .filter(row => (row[2] || '').replace(/^0+/, '').replace(/\./g, '').replace(',', '.') === normalizedPi)
        .forEach(row => piInfo.push(mapBaseRow(row)));
    }

    if (reprRes.status === 'fulfilled' && reprRes.value.data.success && reprRes.value.data.data.values) {
      const rows: string[][] = reprRes.value.data.data.values.slice(1);
      rows
        .filter(row => (row[2] || '').replace(/^0+/, '').replace(/\./g, '').replace(',', '.') === normalizedPi)
        .forEach(row => piInfo.push(mapRepresentacaoRow(row)));
    }

    return piInfo.length > 0 ? piInfo : null;
  } catch (error) {
    console.error('Erro ao buscar informações do PI:', error);
    return null;
  }
};

