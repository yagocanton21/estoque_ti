import { useEffect, useState } from 'react';
import axios from 'axios';
import { FeedbackMessage } from './FeedbackMessage';

interface Situacao {
  atrasado: boolean;
  ultimo: string | null;
}

export function AlertaBackupDiario() {
  const [situacao, setSituacao] = useState<Situacao | null>(null);

  useEffect(() => {
    axios
      .get<Situacao>('/api/sistema/backup-diario')
      .then((res) => setSituacao(res.data))
      .catch((error) => console.error('Erro ao consultar o backup diário:', error));
  }, []);

  if (!situacao?.atrasado) return null;

  const desde = situacao.ultimo
    ? `O último concluído foi em ${new Date(situacao.ultimo).toLocaleString('pt-BR')}.`
    : 'Nenhum backup concluído foi encontrado.';

  return (
    <FeedbackMessage
      feedback={{ type: 'error', text: `O backup diário do Estoque TI está atrasado. ${desde}` }}
    />
  );
}
