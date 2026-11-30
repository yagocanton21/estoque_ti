import type { Equipamento } from './types';
import { BotaoPing, BotoesEdicao, IpLinha } from './ItensLinha';
import { ehEnderecoIp } from './enderecoIp';

interface CardEquipamentoProps {
  equipamento: Equipamento;
  ipCopiadoId: number | null;
  onCopiarIp: (ip: string, id: number) => void;
  onPing?: (nome: string, ip: string) => void;
  onEditar: (eq: Equipamento) => void;
  onExcluir: (eq: Equipamento) => void;
}

export function CardEquipamento({
  equipamento: eq,
  ipCopiadoId,
  onCopiarIp,
  onPing,
  onEditar,
  onExcluir,
}: CardEquipamentoProps) {
  return (
    <div className="machine-list-row">
      <div className="ml-cell ml-machine">
        <strong className="ml-primary" title={eq.nome}>
          {eq.nome}
        </strong>
        <IpLinha ip={eq.ip} copiado={ipCopiadoId === eq.id} onCopiar={(ip) => onCopiarIp(ip, eq.id)} />
      </div>

      <div className="ml-cell">
        <span className="ml-primary ml-regular" title={eq.modelo || ''}>
          {eq.modelo || <span className="ml-muted">—</span>}
        </span>
        <span className="ml-secondary ml-mac">{eq.mac || '—'}</span>
      </div>

      <div className="ml-cell ml-setor">
        <span className="ml-primary ml-regular" title={eq.local || ''}>
          {eq.local || <span className="ml-muted">—</span>}
        </span>
      </div>

      <div className="ml-cell">
        <span className="ml-notes" title={eq.observacoes || ''}>
          {eq.observacoes || '—'}
        </span>
      </div>

      <div className="ml-cell ml-actions">
        {onPing && ehEnderecoIp(eq.ip) && <BotaoPing ip={eq.ip!} onClick={() => onPing(eq.nome, eq.ip!)} />}
        <BotoesEdicao nome={eq.nome} onEditar={() => onEditar(eq)} onExcluir={() => onExcluir(eq)} />
      </div>
    </div>
  );
}
