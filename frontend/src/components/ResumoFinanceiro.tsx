import { useEffect, useState } from 'react';
import axios from 'axios';
import { formatarMoeda } from '../utils/formatters';

interface GastoMensal {
  mes: string;
  total: number;
  compras: number;
  compras_sem_preco: number;
}

interface Resumo {
  valor_estoque: number;
  itens_sem_preco: number;
  meses: GastoMensal[];
}

/** "2026-12" -> "dezembro de 2026" */
function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(ano, numero - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function plural(quantidade: number, um: string, varios: string): string {
  return `${quantidade} ${quantidade === 1 ? um : varios}`;
}

export function ResumoFinanceiro() {
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    axios
      .get<Resumo>('/api/itens/resumo-financeiro')
      .then((resposta) => setResumo(resposta.data))
      .catch((error) => {
        console.error('Erro ao buscar o resumo financeiro:', error);
        setErro(true);
      });
  }, []);

  return (
    <section className="card dashboard-panel dashboard-financeiro">
      <div className="dashboard-card-header">
        <h2>Valores</h2>
      </div>

      {!resumo ? (
        <p className="dashboard-empty">{erro ? 'Não foi possível carregar os valores.' : 'Carregando valores...'}</p>
      ) : (
        <div className="dashboard-financeiro-colunas">
          <div>
            <p className="dashboard-financeiro-rotulo">Valor em estoque</p>
            <strong className="dashboard-financeiro-valor">{formatarMoeda(resumo.valor_estoque)}</strong>
            {resumo.itens_sem_preco > 0 && (
              <p className="dashboard-financeiro-aviso">
                {plural(resumo.itens_sem_preco, 'produto sem preço ficou', 'produtos sem preço ficaram')} fora da soma.
              </p>
            )}
          </div>

          <div>
            <p className="dashboard-financeiro-rotulo">Gasto em compras por mês</p>
            <ul className="dashboard-financeiro-meses">
              {resumo.meses.map((m) => (
                <li key={m.mes}>
                  <span>
                    {nomeDoMes(m.mes)}
                    <small>
                      {plural(m.compras, 'compra', 'compras')}
                      {m.compras_sem_preco > 0 && ` · ${m.compras_sem_preco} sem preço`}
                    </small>
                  </span>
                  <strong>{formatarMoeda(m.total)}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
