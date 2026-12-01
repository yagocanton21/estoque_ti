import { useEffect, useState } from 'react';
import { CampoQuantidade } from '../estoque/CampoQuantidade';
import '../estoque/FormEstoque.css';

export interface NovoEmprestimo {
  item_nome: string;
  pessoa: string;
  quantidade: number;
}

interface ModalNovoEmprestimoProps {
  salvando: boolean;
  /** Mensagem da última tentativa que falhou. */
  erro: string | null;
  onClose: () => void;
  onSalvar: (dados: NovoEmprestimo) => void;
}

export function ModalNovoEmprestimo({ salvando, erro, onClose, onSalvar }: ModalNovoEmprestimoProps) {
  const [itemNome, setItemNome] = useState('');
  const [pessoa, setPessoa] = useState('');
  const [quantidade, setQuantidade] = useState(1);

  useEffect(() => {
    const fecharComEsc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', fecharComEsc);
    return () => document.removeEventListener('keydown', fecharComEsc);
  }, [onClose]);

  const enviar = (evento: React.FormEvent) => {
    evento.preventDefault();
    onSalvar({ item_nome: itemNome.trim(), pessoa: pessoa.trim(), quantidade });
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="edit-modal emprestimo-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="novo-emprestimo-titulo"
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <div className="edit-modal-header">
          <div>
            <h2 id="novo-emprestimo-titulo">Novo empréstimo</h2>
          </div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>

        <form onSubmit={enviar} className="simple-form">
          <label className="form-field" htmlFor="emprestimo-produto">
            <span>Produto ou equipamento</span>
            <input
              id="emprestimo-produto"
              type="text"
              value={itemNome}
              onChange={(evento) => setItemNome(evento.target.value)}
              placeholder="Ex: Fone de Ouvido"
              required
              minLength={2}
              maxLength={150}
              autoFocus
              autoComplete="off"
            />
          </label>

          <label className="form-field" htmlFor="emprestimo-pessoa">
            <span>Nome da pessoa</span>
            <input
              id="emprestimo-pessoa"
              type="text"
              value={pessoa}
              onChange={(evento) => setPessoa(evento.target.value)}
              placeholder="Ex: João da Silva"
              required
              minLength={2}
              maxLength={150}
              autoComplete="off"
            />
          </label>

          <CampoQuantidade
            id="emprestimo-quantidade"
            rotulo="Quantidade"
            valor={quantidade}
            minimo={1}
            onChange={setQuantidade}
          />

          {erro && <p className="emprestimo-erro" role="alert">{erro}</p>}

          <div className="edit-modal-actions emprestimo-modal-acoes">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={salvando}>
              {salvando ? 'Registrando...' : 'Registrar empréstimo'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
