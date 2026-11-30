import { useState } from 'react';
import type { TipoEquipamento } from './types';
import './FiltrosMaquinas.css';

interface SeletorCategoriaProps {
  tipos: TipoEquipamento[];
  valor: string;
  valorMaquinas: string;
  onSelecionar: (valor: string) => void;
  onNova: () => void;
  /** Ausentes na aba Máquinas, que não pode ser renomeada nem excluída. */
  onRenomear?: () => void;
  onExcluir?: () => void;
}

export function SeletorCategoria({
  tipos,
  valor,
  valorMaquinas,
  onSelecionar,
  onNova,
  onRenomear,
  onExcluir,
}: SeletorCategoriaProps) {
  const [menuAberto, setMenuAberto] = useState(false);

  const escolher = (acao: () => void) => {
    setMenuAberto(false);
    acao();
  };

  return (
    <div className="ips-selector">
      <label className="ips-selector-field">
        <span>Categoria</span>
        <select value={valor} onChange={(e) => onSelecionar(e.target.value)}>
          <option value={valorMaquinas}>Máquinas</option>
          {tipos.map((t) => (
            <option key={t.id} value={`tipo-${t.id}`}>
              {t.nome} ({t.total})
            </option>
          ))}
        </select>
      </label>

      <div
        className="maquinas-menu"
        onKeyDown={(e) => e.key === 'Escape' && setMenuAberto(false)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMenuAberto(false);
        }}
      >
        <button
          type="button"
          className="btn btn-outline maquinas-menu-toggle"
          onClick={(e) => {
            e.currentTarget.focus();
            setMenuAberto((aberto) => !aberto);
          }}
          aria-expanded={menuAberto}
          aria-label="Opções de categoria"
        >
          ⋯
        </button>
        {menuAberto && (
          <div className="maquinas-menu-list">
            <button type="button" onClick={() => escolher(onNova)}>
              Nova categoria
            </button>
            {onRenomear && (
              <button type="button" onClick={() => escolher(onRenomear)}>
                Renomear categoria
              </button>
            )}
            {onExcluir && (
              <button type="button" className="ips-selector-delete" onClick={() => escolher(onExcluir)}>
                Excluir categoria
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
