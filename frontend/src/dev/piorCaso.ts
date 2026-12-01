/**
 * Dados de teste das telas Consultar Produtos, Relação de IPs e Lista de Compras.
 * Só existe no servidor de desenvolvimento e só age com ?data= no endereço:
 *   http://localhost:5173/?data=pior#/consulta_estoque
 * Com ?data= nenhuma chamada chega à API: nada é lido nem gravado no banco.
 */
import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';

const MODOS = { demo: 'Demo', pior: 'Pior caso', vazio: 'Vazio', um: 'Um', muitos: '1.284' } as const;
type Modo = keyof typeof MODOS;

const AGORA = '2026-12-01T12:00:00';

// ---------------------------------------------------------------- produtos
const produto = (id: number, nome: string, marca: string | null, modelo: string | null, quantidade: number, minimo: number | null, foto: string | null = null) =>
  ({ id, nome, marca, modelo, quantidade, quantidade_minima: minimo, foto_url: foto });

const PRODUTOS = {
  demo: [
    produto(1, 'Mouse USB', 'Logitech', 'M90', 8, 3),
    produto(2, 'Toner HP 85A', 'HP', 'CE285A', 2, 5),
    produto(3, 'SSD 480GB', 'Kingston', 'A400', 4, 2),
    produto(4, 'Teclado ABNT2', 'Dell', 'KB216', 6, 6),
  ],
  pior: [
    // limites do cadastro: nome 200, marca e modelo 100
    produto(1, 'Cabo de força tripolar para fonte de servidor e nobreak, padrão NBR 14136, 10A 250V, 3x0,75mm², comprimento de 1,80 metro, conector IEC 60320 C13 fêmea moldado, cor preta, certificado pelo INMETRO', 'Hewlett Packard Enterprise Company Networking & Infrastructure Solutions Division Latin America Ltda', 'AF556A-JD-2026-REV.B-BR-LATAM-OEM-BULK-PACK-WITH-RETENTION-CLIP-1.83M-C13-C14-BLACK-ROHS-COMPLIANT', 1284000, 1000000),
    produto(2, 'DisplayPortToHDMIAdapterUltraHD4K60HzActiveConverterV2', 'TP-LINK', 'TL-SG1024DE_V4.20(UN)_FIRMWARE_20250914', 0, 0),
    produto(3, 'HD', null, null, 1, null, '/uploads/foto-que-nao-existe.jpg'),
    produto(4, '<b>Fonte</b> & "adaptador" 12V', '  ', 'x', 1, 1, 'https://example.test/imagens/produto.jpg'),
    produto(5, 'Toner', 'Brother', null, 99999999, 2147483647),
    produto(6, 'Suporte articulado para dois monitores', null, 'F80N', 3, 3),
  ],
};

// ---------------------------------------------------------------- compras
const cotacao = (id: number, fornecedor: string, preco: number, frete: number, selecionado: boolean) =>
  ({ id, lista_compras_id: id, fornecedor, preco_unitario: preco, frete, selecionado, link: null, data_cotacao: AGORA });

const compra = (id: number, nome: string, quantidade: number, status: string, orcamentos: ReturnType<typeof cotacao>[]) =>
  ({ id, item_id: null, nome, quantidade, status, link: null, data_compra: null, tem_pdf: false, pdf_nome: null, pdf_atualizado_em: null, orcamentos });

const COMPRAS = {
  demo: [
    compra(1, 'SSD 480GB', 2, 'pendente', [cotacao(1, 'Kabum', 189.9, 20, true)]),
    compra(2, 'Toner HP 85A', 5, 'comprado', [cotacao(2, 'Amazon', 74.5, 0, false)]),
  ],
  pior: [
    compra(1, 'Licença Microsoft 365 Business Premium anual por usuário com Defender for Office 365 Plano 1, Intune e Azure Information Protection, renovação 2026-2027, faturamento em nome da matriz e filiais', 1284, 'pendente', [
      cotacao(1, 'Distribuidora Nacional de Equipamentos de Informática e Telecomunicações do Vale do Paraíba Comércio, Importação e Exportação Ltda - EPP (Filial São José dos Campos)', 1289.9, 1450.5, true),
    ]),
    compra(2, 'NotebookDellLatitude5450i7165UvPro32GB1TBSSDWindows11Pro', 99999, 'comprado', [
      cotacao(2, 'www.lojaoficialdeinformaticaeacessorios.com.br', 0.01, 0, false),
    ]),
    compra(3, 'HD', 1, 'pendente', []),
    compra(4, '<i>Switch</i> & "patch panel"', 1, 'comprado', [cotacao(4, 'X', 1, 0.1, false), cotacao(5, 'Y', 2, 0, false), cotacao(6, 'Z', 3, 0, false)]),
  ],
};

// ---------------------------------------------------------------- rede
const maquina = (id: number, dados: Record<string, string | null>) => ({
  id, usuario: null, nome_maquina: `PC-${id}`, usuario_ad: null, ip: null, sistema_operacional: null,
  office: null, setor: null, antivirus: null, observacoes: null, ativo: true, data_criacao: AGORA, data_atualizacao: AGORA, ...dados,
});

const MAQUINAS = {
  demo: [
    maquina(1, { nome_maquina: 'PC-RH01', usuario: 'Ana Souza', usuario_ad: 'ana.souza', ip: '192.168.10.21', setor: 'RH', sistema_operacional: 'Windows 11', office: 'Office 2021', antivirus: 'Defender' }),
    maquina(2, { nome_maquina: 'PC-FIN02', usuario: 'João Lima', usuario_ad: 'joao.lima', ip: '192.168.10.34', setor: 'Financeiro', sistema_operacional: 'Windows 10', office: 'Microsoft 365', antivirus: 'Defender' }),
  ],
  pior: [
    // nome da máquina: limite 100; os demais campos não têm limite no backend
    maquina(1, {
      nome_maquina: 'DESKTOP-ADMINISTRATIVO-FINANCEIRO-CONTROLADORIA-MATRIZ-BOM-JESUS-DOS-PERDOES-SALA-REUNIOES-02-NOVO',
      usuario: 'Maria Aparecida de Albuquerque Vasconcelos e Figueiredo Sant’Anna Júnior',
      usuario_ad: 'ARTHI\\maria.aparecida.albuquerque.vasconcelos.figueiredo',
      ip: '192.168.100.101 / 192.168.100.102 / 10.255.255.254',
      setor: 'Planejamento e Controle de Produção, Almoxarifado e Expedição',
      sistema_operacional: 'Windows 11 Pro for Workstations 24H2 (Build 26100.2314) 64 bits',
      office: 'Microsoft Office LTSC Professional Plus 2024 Volume License',
      antivirus: 'Kaspersky Endpoint Security for Business Advanced 12.6.0.438',
      observacoes: 'Equipamento reserva.',
    }),
    maquina(2, { nome_maquina: 'PC', usuario: 'Jo', ip: 'Wi-Fi: ARTHI-VISITANTES-5GHZ-ANDAR-SUPERIOR-ESCRITORIO-COMERCIAL' }),
    maquina(3, { nome_maquina: 'SRV-ARQUIVOSBACKUPREPLICACAOSECUNDARIA', usuario: '王秀英', usuario_ad: '@dana', ip: '192.168.100.101', setor: 'TI', sistema_operacional: 'UbuntuServer24.04.1LTSGNULinux6.8.0-49-generic', antivirus: 'ClamAV' }),
    maquina(4, { nome_maquina: 'NOTE-04' }),
  ],
};

const equipamento = (id: number, dados: Record<string, string | null>) => ({
  id, tipo_id: 1, nome: `EQ-${id}`, ip: null, mac: null, modelo: null, local: null, observacoes: null,
  ativo: true, data_criacao: AGORA, data_atualizacao: AGORA, ...dados,
});

const EQUIPAMENTOS = {
  demo: [equipamento(1, { nome: 'AP Recepção', ip: '192.168.10.5', mac: 'AA:BB:CC:11:22:33', modelo: 'UniFi U6', local: 'Recepção' })],
  pior: [
    equipamento(1, {
      nome: 'Access Point Ubiquiti do Galpão de Expedição, corredor central entre as docas 3 e 4, teto',
      ip: '192.168.100.201 / 192.168.100.202', mac: 'AA:BB:CC:11:22:33 / DD:EE:FF:44:55:66',
      modelo: 'UniFi-U7-Pro-Max-WiFi7-TriBand-BE19000-Enterprise-Ceiling-Mount', local: 'GalpãoDeExpediçãoERecebimentoDeMateriasPrimas',
      observacoes: 'Alimentado por PoE+ pela porta 24 do switch do rack 2. Reiniciar pela controladora; não desligar na tomada. Senha com o responsável. Trocar o suporte na próxima parada programada de manutenção.',
    }),
    equipamento(2, { nome: 'AP' }),
  ],
};

const TIPOS = {
  demo: [{ id: 1, nome: 'Access Points', total: 1 }, { id: 2, nome: 'Coletores', total: 4 }],
  pior: [
    { id: 1, nome: 'Controladoras, Access Points e Repetidores de Rede Sem Fio das Unidades Fabris e Administrativas', total: 1284 },
    ...['Coletores de dados', 'Roteadores', 'Switches gerenciáveis', 'Impressoras térmicas', 'Relógios de ponto', 'Câmeras IP', 'Nobreaks', 'Telefones VoIP'].map((nome, i) => ({ id: i + 2, nome, total: i })),
  ],
};

// ---------------------------------------------------------------- montagem
/** Repete os registros normais até a quantidade pedida, com id e nome diferentes. */
function repetir<T extends { id: number }>(base: T[], campo: keyof T, vezes: number): T[] {
  return Array.from({ length: vezes }, (_, i) => ({ ...base[i % base.length], id: i + 1, [campo]: `${String(base[i % base.length][campo])} ${i + 1}` }));
}

function conjunto<T extends { id: number }>(dados: { demo: T[]; pior: T[] }, campo: keyof T, modo: Modo): T[] {
  if (modo === 'vazio') return [];
  if (modo === 'um') return dados.demo.slice(0, 1);
  if (modo === 'muitos') return repetir(dados.demo, campo, 1284);
  return dados[modo];
}

function responder(url: URL, modo: Modo): unknown {
  const caminho = url.pathname;
  const skip = Number(url.searchParams.get('skip') ?? 0);
  const limit = Number(url.searchParams.get('limit') ?? 25);
  const pagina = <T>(lista: T[]) => ({
    items: lista.slice(skip, skip + limit), total: lista.length,
    pagina: Math.floor(skip / limit) + 1, total_paginas: Math.max(1, Math.ceil(lista.length / limit)),
  });

  const produtos = conjunto(PRODUTOS, 'nome', modo);
  const compras = conjunto(COMPRAS, 'nome', modo);
  const maquinas = conjunto(MAQUINAS, 'nome_maquina', modo);
  const equipamentos = conjunto(EQUIPAMENTOS, 'nome', modo);
  const variante = modo === 'pior' ? 'pior' : 'demo';
  const unicos = (campo: 'setor' | 'sistema_operacional' | 'office' | 'antivirus') =>
    [...new Set(maquinas.map((m) => m[campo] as string | null).filter(Boolean))];

  if (caminho === '/api/auth/me') return { username: 'teste', autenticado: true };
  if (caminho === '/api/itens/paginado') return pagina(produtos);
  if (caminho === '/api/itens/' || caminho === '/api/itens/buscar') return produtos.slice(0, caminho.endsWith('buscar') ? 5 : undefined);
  if (/^\/api\/itens\/\d+\/historico$/.test(caminho)) {
    const item = produtos.find((p) => p.id === Number(caminho.split('/')[3])) ?? produtos[0];
    const movimento = { id: 1, tipo: 'saida', quantidade: 1, quantidade_anterior: item.quantidade + 1, quantidade_resultante: item.quantidade, motivo: null, data: AGORA,
      entregue_para: modo === 'pior' ? MAQUINAS.pior[0].usuario : 'Ana Souza', observacao: modo === 'pior' ? EQUIPAMENTOS.pior[0].observacoes : 'Troca' };
    return { item, total_entradas: 0, total_saidas: 1, total_ajustes: 0, movimentacoes: [movimento] };
  }

  if (caminho === '/api/lista-compras/pendentes/paginado') return pagina(compras);
  if (caminho === '/api/lista-compras/metricas') {
    const pendentes = compras.filter((c) => c.status === 'pendente').length;
    return { total_pendentes: pendentes, total_comprados: compras.length - pendentes, total_entregues: modo === 'pior' ? 1284000 : compras.length,
      valor_total_estimado: modo === 'pior' ? 1_864_197.43 : modo === 'vazio' ? 0 : 640 };
  }
  if (caminho === '/api/lista-compras/') return compras;
  if (/^\/api\/lista-compras\/\d+$/.test(caminho)) return compras.find((c) => c.id === Number(caminho.split('/')[3])) ?? compras[0];
  if (caminho === '/api/lista-compras/orcamentos/itens-cotados') return [];
  if (caminho === '/api/lista-compras/orcamentos/historico') {
    const pedidos = compras.filter((c) => c.orcamentos.length > 0).slice(0, 10).map((c) => ({
      lista_compras_id: c.id, item_id: null, nome: c.nome, quantidade: c.quantidade, status: c.status, data_registro: AGORA, data_compra: null,
      fornecedor_vencedor: c.orcamentos[0].fornecedor, preco_unitario_vencedor: c.orcamentos[0].preco_unitario,
      preco_total_vencedor: c.orcamentos[0].preco_unitario * c.quantidade, total_cotacoes: c.orcamentos.length, tem_pdf: false, pdf_nome: null,
      cotacoes: c.orcamentos.map((o) => ({ ...o, preco_total: o.preco_unitario * c.quantidade + o.frete })),
    }));
    const primeiro = pedidos[0];
    return { termo: null, item_id: null, pagina: 1, tamanho_pagina: 10, total_pedidos: pedidos.length, total_paginas: 1, pedidos, cotacoes: [],
      estatisticas: { total_cotacoes: pedidos.length, total_pedidos: pedidos.length, menor_preco_unitario: primeiro?.preco_unitario_vencedor ?? null,
        fornecedor_menor_preco: primeiro?.fornecedor_vencedor ?? null, ultimo_preco_pago: primeiro?.preco_unitario_vencedor ?? null,
        ultimo_fornecedor_pago: primeiro?.fornecedor_vencedor ?? null, data_ultima_compra: AGORA, media_preco_unitario: primeiro?.preco_unitario_vencedor ?? null } };
  }

  if (caminho === '/api/relacao-ips/') return pagina(maquinas);
  if (caminho === '/api/relacao-ips/setores') return unicos('setor');
  if (caminho === '/api/relacao-ips/filtros') return { sistemas_operacionais: unicos('sistema_operacional'), offices: unicos('office'), antivirus: unicos('antivirus') };
  if (caminho === '/api/relacao-ips/estatisticas') {
    return { total_maquinas: maquinas.length, total_com_ip: maquinas.filter((m) => m.ip).length, total_com_ad: maquinas.filter((m) => m.usuario_ad).length, total_setores: unicos('setor').length };
  }
  if (caminho === '/api/equipamentos/tipos') return modo === 'vazio' ? [] : TIPOS[variante];
  if (caminho === '/api/equipamentos/locais') return [...new Set(equipamentos.map((e) => e.local).filter(Boolean))];
  if (caminho === '/api/equipamentos/') return pagina(equipamentos);
  if (caminho === '/api/rede/conflitos') return [];
  if (caminho === '/api/rede/status') {
    const registro = (categoria: string, id: number, tipo_id: number | null, i: number) => ({
      categoria, id, tipo_id, situacao: i % 2 ? 'offline' : 'online', ultima_resposta_em: AGORA,
      conflitos: modo === 'pior' && i === 0 ? [{ ip: '192.168.100.101', categoria: 'maquina', id: 3, nome: MAQUINAS.pior[2].nome_maquina }] : [],
    });
    return { intervalo_minutos: 5, verificado_em: modo === 'vazio' ? null : AGORA,
      registros: [...maquinas.map((m, i) => registro('maquina', m.id, null, i)), ...equipamentos.map((e, i) => registro('equipamento', e.id, 1, i))] };
  }
  if (caminho === '/api/backups/resumo') return { versao: '', atualizado_em: AGORA, total: 0, agentes: 0, contagem: {}, problemas: 0, itens: [], alertas_abertos: 0 };
  return [];
}

function seletor(atual: Modo) {
  const barra = document.createElement('div');
  barra.setAttribute('data-seletor-teste', '');
  barra.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:99999;display:flex;gap:2px;padding:3px;background:#555a66;border-radius:999px;font:12px system-ui,sans-serif;white-space:nowrap';
  (Object.keys(MODOS) as Modo[]).forEach((modo) => {
    const link = document.createElement('a');
    const endereco = new URL(window.location.href);
    endereco.searchParams.set('data', modo);
    link.textContent = MODOS[modo];
    link.href = endereco.href;
    // o hash pode ter mudado desde a montagem do seletor
    link.addEventListener('click', () => {
      endereco.hash = window.location.hash;
      link.href = endereco.href;
    });
    link.style.cssText = `padding:4px 10px;border-radius:999px;text-decoration:none;color:${modo === atual ? '#111' : '#fff'};background:${modo === atual ? '#fff' : 'transparent'}`;
    barra.appendChild(link);
  });
  document.body.appendChild(barra);
}

export function ativarDadosDeTeste() {
  const modo = new URLSearchParams(window.location.search).get('data');
  if (!modo || !(modo in MODOS)) return;

  const adaptador: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const url = new URL(axios.getUri(config), window.location.origin);
    const leitura = (config.method ?? 'get').toLowerCase() === 'get';
    return { data: leitura ? responder(url, modo as Modo) : {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  axios.defaults.adapter = adaptador;

  // pula o login sem substituir uma sessão real
  if (!localStorage.getItem('estoque_ti_token') && !sessionStorage.getItem('estoque_ti_token')) {
    sessionStorage.setItem('estoque_ti_token', 'dados-de-teste');
    sessionStorage.setItem('estoque_ti_user', 'teste');
  }
  seletor(modo as Modo);
}
