import { useState } from 'react';
import { FeedbackMessage, type Feedback } from '../FeedbackMessage';
import { CadastroImpressoras } from './CadastroImpressoras';
import { LancamentoMes } from './LancamentoMes';
import { ResumoAno } from './ResumoAno';
import './Impressoras.css';

const TELAS = { lancamento: 'Lançamento do mês', resumo: 'Resumo do ano', cadastro: 'Cadastro' };

export function Impressoras() {
  const [tela, setTela] = useState<keyof typeof TELAS>('lancamento');
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  return (
    <>
      <div className="impressoras-header">
        <h1>Impressoras</h1>
        <p>Contadores, franquias e custo mensal das impressoras.</p>
      </div>

      <div className="impressoras-telas" role="group" aria-label="Telas de impressoras">
        {(Object.keys(TELAS) as (keyof typeof TELAS)[]).map((chave) => (
          <button
            key={chave}
            type="button"
            className={`btn ${tela === chave ? 'btn-primary' : 'btn-outline'}`}
            aria-pressed={tela === chave}
            onClick={() => { setTela(chave); setFeedback(null); }}
          >
            {TELAS[chave]}
          </button>
        ))}
      </div>

      <FeedbackMessage feedback={feedback} onDismiss={() => setFeedback(null)} />

      {tela === 'lancamento' && <LancamentoMes onFeedback={setFeedback} />}
      {tela === 'resumo' && <ResumoAno onFeedback={setFeedback} />}
      {tela === 'cadastro' && <CadastroImpressoras onFeedback={setFeedback} />}
    </>
  );
}
