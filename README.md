# Dashboard Nacional - Campanhas de Mídia Online

Dashboard para visualização e análise de campanhas de mídia online da Agência Nacional.

- **Cliente:** Ministério da Saúde (representado pelo logo do Governo Federal / gov.br)
- **Veículos:** Dailymotion, Cittamobi e Moovit
- **Fonte de dados:** planilha "Consolidado" (`1lpjCAUvnFJHiSTeMZKRangle24qu1wyo_d4F41yjdJQ`), configurada em `src/services/api.ts`
- **Informações de PI:** planilha compartilhada de PIs (abas `base` e `representacao`)

Quando a coluna Cliente ou Campanha vem vazia, o valor é deduzido do "Campaign Name"
(nomenclatura `mês_agência_cliente_campanha_..._veículo_PI`).

Para um novo cliente: acrescente a planilha em `CAMPAIGN_SOURCES` (`src/services/api.ts`), se for
separada, e o logo em `clientLogos` (`src/components/CampaignList.tsx`). Para um novo veículo, o logo
vai em `vehicleLogoImages` (`src/components/VehicleMetrics.tsx`).

## 🚀 Tecnologias

- **React 19** com **TypeScript**
- **Vite** - Build tool
- **Tailwind CSS** - Estilização
- **Recharts** - Gráficos
- **Axios** - Requisições HTTP
- **date-fns** - Manipulação de datas
- **Context API** - Gerenciamento de estado

## 📊 Funcionalidades

- ✅ Visualização de campanhas ativas/inativas (últimos 7 dias)
- ✅ Big numbers: Investimento, Impressões, Cliques, Views, Engajamento
- ✅ Métricas e taxas: CPM, CPC, CPV, CPE, CTR, VTR, Taxa de Engajamento
- ✅ Gráfico de linha com evolução de impressões ao longo do tempo
- ✅ Integração com Google Sheets via API
- ✅ Context API para gerenciar dados consolidados
- ✅ Filtros preparados: Date, Veículo, Tipo de Compra, Campanha

## 📁 Estrutura do Projeto

```
src/
├── components/          # Componentes React
│   ├── Header.tsx       # Cabeçalho AD Desk + agência
│   ├── BigNumbers.tsx   # Métricas principais
│   ├── CampaignList.tsx # Lista de campanhas
│   └── ImpressionsChart.tsx # Gráfico de impressões
├── contexts/            # Context API
│   └── CampaignContext.tsx # Gerenciamento de dados e filtros
├── services/            # Serviços
│   └── api.ts          # Integração com APIs
├── types/              # Tipos TypeScript
│   └── campaign.ts     # Tipos de dados
├── styles/             # Estilos
│   └── index.css       # Tailwind CSS
├── images/             # Imagens
│   └── ...             # Logos de clientes e veículos
├── App.tsx             # Componente principal
└── main.tsx            # Entry point
```

## 📈 Campos de Dados

- **Date** - Data da veiculação
- **Campaign name** - Nome da campanha
- **Ad Set Name** - Nome do conjunto de anúncios
- **Ad Name** - Nome do anúncio
- **Cost** - Custo/Investimento
- **Impressions** - Impressões
- **Reach** - Alcance
- **Clicks** - Cliques
- **Video views** - Visualizações de vídeo
- **Video completions** - Vídeos completos
- **Total engagements** - Engajamento total
- **Veículo** - Plataforma (LinkedIn, Facebook, etc.)
- **Tipo de Compra** - CPM, CPC, etc.
- **Campanha** - Nome da campanha do cliente

## 🎨 Indicadores de Status

- 🟢 **Verde** - Campanha ativa nos últimos 7 dias (impressões/cliques/views > 0 e investimento > 0)
- ⚫ **Cinza** - Campanha inativa

## 🛠️ Comandos

```bash
# Instalar dependências
npm install

# Rodar em desenvolvimento
npm run dev

# Build de produção
npm run build

# Preview do build
npm run preview
```

## 🌐 Acesso

Servidor de desenvolvimento: **http://localhost:5174/**

---

Desenvolvido por GO ON
